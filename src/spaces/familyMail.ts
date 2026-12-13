import {randomInt,randomUUID} from "node:crypto";
import type {Express} from "express";

// Codes are short-lived and private to the requesting browser. No room data goes to the mail provider.
export function familyMail(app:Express,active:(invite:string)=>boolean,deliver=fetch){
  const key=process.env.RESEND_API_KEY,from=process.env.BBTV_MAIL_FROM;
  const enabled=!!key&&!!from;
  const pending=new Map<string,{email:string;code:string;expires:number;tries:number}>();
  const limits=new Map<string,number>();
  const clean=()=>{
    for(const [id,row] of pending)if(row.expires<Date.now())pending.delete(id);
    for(const [id,end] of limits)if(end<Date.now())limits.delete(id);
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
    try{
      if(challenge){
        const item=pending.get(challenge);
        if(!item||++item.tries>5||item.code!==code){res.sendStatus(400);return}
        pending.delete(challenge);
        await mail(item.email,"A week since your family catch-up","One week ago, you made time for family. Want to share a story from this week? Start a fresh room at https://bbtv.onrender.com/spaces?mode=family","in 7 days");
        res.json({scheduled:true});return;
      }
      if(typeof email!=="string"||email.length>254||!(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))){res.sendStatus(400);return}
      const address=email.toLowerCase();
      if(limits.has(address)||limits.has(req.body.invite)||limits.size>=120){res.sendStatus(429);return}
      limits.set(address,Date.now()+600000);limits.set(req.body.invite,Date.now()+10000);
      const id=randomUUID(),pin=String(randomInt(100000,1000000));
      await mail(address,"Verify your BBTV reminder","Your code is "+pin+". It expires in ten minutes. If you didn’t ask for this, ignore this email.");
      pending.set(id,{email:address,code:pin,expires:Date.now()+600000,tries:0});
      res.json({challenge:id});
    }catch{res.sendStatus(503)}
  });
  return ()=>clearInterval(timer);
}
