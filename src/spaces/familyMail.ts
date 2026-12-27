import {randomInt,randomUUID} from "node:crypto";
import type {Express} from "express";
import {clientAddress,proxyHops,WindowLimiter} from "../shared/serverSecurity.ts";

// Codes are short-lived and private to the requesting browser. No room data goes to the mail provider.
export function familyMail(app:Express,active:(invite:string)=>boolean,deliver=fetch){
  const key=process.env.RESEND_API_KEY,from=process.env.BBTV_MAIL_FROM;
  const enabled=!!key&&!!from;
  const pending=new Map<string,{email:string;invite:string;code:string;expires:number;tries:number}>();
  const addressLimits=new WindowLimiter(1,600000);
  const inviteLimits=new WindowLimiter(1,10000);
  const ipLimits=new WindowLimiter(10,600000);
  const verificationLimits=new WindowLimiter(60,600000);
  const trustHops=proxyHops(process.env.BBTV_TRUST_PROXY_HOPS);
  let appUrl="https://bbtv.onrender.com";
  if(process.env.APP_URL){try{
    const candidate=new URL(process.env.APP_URL);
    if(candidate.protocol==="https:"&&!candidate.username&&!candidate.password)appUrl=candidate.origin;
    else console.warn("APP_URL must use HTTPS for family reminder links.");
  }catch{console.warn("APP_URL is not a valid URL for family reminder links.")}}
  const clean=()=>{
    for(const [id,row] of pending)if(row.expires<Date.now())pending.delete(id);
    addressLimits.prune();inviteLimits.prune();ipLimits.prune();verificationLimits.prune();
  };
  const timer=setInterval(clean,60000);timer.unref();
  async function mail(to:string,subject:string,text:string,scheduled_at?:string){
    const response=await deliver("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({from,to:[to],subject,text,scheduled_at}),signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error("Delivery unavailable");
  }
  app.get("/api/family/reminders",(_,res)=>{res.set("Cache-Control","no-store").json({enabled})});
  app.post("/api/family/reminders",async(req,res)=>{
    res.set("Cache-Control","no-store");
    if(!enabled||!req.is("application/json")||typeof req.body?.invite!=="string"||!active(req.body.invite)){
      res.sendStatus(403);return;
    }
    clean();
    const {email,challenge,code}=req.body;
    const address=clientAddress(req,trustHops);
    try{
      if(challenge){
        if(!verificationLimits.take(address)){res.sendStatus(429);return}
        if(typeof challenge!=="string"||typeof code!=="string"||!/^\d{6}$/.test(code)){res.sendStatus(400);return}
        const item=pending.get(challenge);
        if(!item||item.invite!==req.body.invite){res.sendStatus(400);return}
        if(item.code!==code){if(++item.tries>=5)pending.delete(challenge);res.sendStatus(400);return}
        pending.delete(challenge);
        await mail(item.email,"A week since your family catch-up","One week ago, you made time for family. Want to share a story from this week? Start a fresh room at "+appUrl+"/spaces?mode=family","in 7 days");
        res.json({scheduled:true});return;
      }
      if(typeof email!=="string"||email.length>254||!(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))){res.sendStatus(400);return}
      const recipient=email.toLowerCase();
      // Bound in-flight challenges independently of user cooldowns to protect process memory.
      if(pending.size>=2000||!ipLimits.take(address)||!inviteLimits.take(req.body.invite)||!addressLimits.take(recipient)){res.sendStatus(429);return}
      const id=randomUUID(),pin=String(randomInt(100000,1000000));
      pending.set(id,{email:recipient,invite:req.body.invite,code:pin,expires:Date.now()+600000,tries:0});
      try{await mail(recipient,"Verify your BBTV reminder","Your code is "+pin+". It expires in ten minutes. If you didn't ask for this, ignore this email.")}
      catch(error){pending.delete(id);throw error}
      res.json({challenge:id});
    }catch{res.sendStatus(503)}
  });
  return ()=>clearInterval(timer);
}
