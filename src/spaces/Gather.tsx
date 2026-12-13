import {useEffect,useState} from "react";
import {CalendarDays,FileUp,Timer} from "lucide-react";
import type {RoomRequest,Space} from "./protocol";

type Props={space:Space;host:boolean;online:boolean;offset:number;send:(request:RoomRequest)=>boolean;file:{filename:string;data:string;author:string}|null};

function download(blob:Blob,name:string){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function Meeting({space,host,online,offset,send,file}:Props){
  const [speaker,setSpeaker]=useState("");
  const [seconds,setSeconds]=useState(60);
  const [topic,setTopic]=useState("");
  const [error,setError]=useState("");
  const [now,setNow]=useState(Date.now);
  const turn=space.turn;
  const left=turn?Math.max(0,Math.ceil((turn.until-now-offset)/1000)):seconds;
  useEffect(()=>{
    if(!turn?.until)return;
    setNow(Date.now());
    const tick=setInterval(()=>{setNow(Date.now());if(Date.now()+offset>=turn.until)clearInterval(tick)},250);
    return ()=>clearInterval(tick);
  },[turn?.until,offset]);
  const chosen=space.members.find(m=>m.id===speaker)||space.members.find(m=>m.hand)||space.members[0];
  const speaking=space.members.find(m=>m.id===turn?.speaker);
  async function share(f:File){
    setError("");
    if(f.size>1048576||!f.size||!/[.](pdf|pptx)$/i.test(f.name)){setError("Choose a PDF or PPTX up to 1 MB.");return}
    try{
      const bytes=new Uint8Array(await f.arrayBuffer());
      let binary="";
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      send({type:"handout",filename:f.name.slice(-90).replace(/[^a-zA-Z0-9 _().-]/g,"_"),data:btoa(binary)});
    }catch{setError("Couldn’t read that file.")}
  }
  return <section className="round" aria-label="Speaking round">
    <div className="round-top"><Timer size={18}/><strong>{turn?(speaking?.name||"Speaker left"):"Speaking round"}</strong>
    {turn&&<span>{turn.topic}</span>}
    <b className={left<=10?"ending":""} role="timer">{Math.floor(left/60)}:{String(left%60).padStart(2,"0")}</b>
    {host&&turn&&<button className="space-button" disabled={!online} onClick={()=>send({type:"turn",seconds:0,speaker:"",topic:""})}>Reset timer</button>}</div>
    {turn&&!left&&<strong role="status">Time’s up · finish your thought</strong>}
    {host&&!turn&&<form onSubmit={e=>{e.preventDefault();send({type:"turn",seconds,speaker:chosen.id,topic})}}>
      <input aria-label="Discussion topic" placeholder="Topic or interview question" maxLength={120} value={topic} onChange={e=>setTopic(e.target.value)}/>
      <select aria-label="Choose speaker" value={chosen?.id} onChange={e=>setSpeaker(e.target.value)}>{space.members.map(m=><option key={m.id} value={m.id}>{m.name}{m.hand?" · hand up":""}</option>)}</select>
      <select aria-label="Speaking time" value={seconds} onChange={e=>setSeconds(Number(e.target.value))}>{[30,60,120,180,300,600].map(t=><option key={t} value={t}>{t===30?"30 sec":t/60+" min"}</option>)}</select>
      <button className="space-button solid" disabled={!online||!chosen}>Start timer</button>
    </form>}
    {!host&&!turn&&<small>The host can start a timed turn. Raise your hand to speak.</small>}
    <details open={!!file}><summary><FileUp size={15}/> Share a handout {file?"· "+file.filename:""}</summary>
      <p>Choose a PDF or PowerPoint file up to 1 MB to send immediately to everyone here. Only the latest file stays available during this meeting. For larger slides, use Share.</p>
      <input aria-label="Send a handout" disabled={!online} type="file" accept=".pdf,.pptx" onChange={e=>{const f=e.target.files?.[0];if(f)void share(f);e.target.value=""}}/>
      {file&&<button className="space-button" onClick={()=>download(new Blob([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))]),file.filename)}>Download {file.filename} from {file.author}</button>}
      {error&&<span role="alert">{error}</span>}
    </details>
  </section>
}

const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
export function FamilyTime({invite}:{invite:string}){
  const [days,setDays]=useState(7);
  const [visit]=useState(()=>new Date());
  const next=new Date(visit);
  if(days===7)next.setDate(next.getDate()+7);
  else{
    const day=next.getDate();
    next.setDate(1);next.setMonth(next.getMonth()+days);
    next.setDate(Math.min(day,new Date(next.getFullYear(),next.getMonth()+1,0).getDate()));
  }
  const dates=stamp(next)+"/"+stamp(new Date(+next+1800000));
  const text="Time for a family catch-up?";
  const details="You got together on "+visit.toLocaleDateString()+". What’s one thing you’d like to share this time? Start a fresh room at "+location.origin+"/spaces";
  const params=new URLSearchParams({action:"TEMPLATE",text,details,dates});
  function calendar(){
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//BBTV//Family//EN","BEGIN:VEVENT","UID:"+crypto.randomUUID()+"@bbtv","DTSTAMP:"+stamp(visit),"DTSTART:"+stamp(next),"DURATION:PT30M","SUMMARY:"+text,"DESCRIPTION:Remember your family catch-up? Open BBTV for another call.","URL:"+location.origin+"/spaces","BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:"+text,"END:VALARM","END:VEVENT","END:VCALENDAR",""];
    download(new Blob([lines.join("\r\n")],{type:"text/calendar"}),"Family-catch-up.ics");
  }
  return <details className="family-date"><summary><CalendarDays size={17}/> Same time next week?</summary>
    <p>Save a family photo or a story in the shared cards below. Set a private reminder for your next call. No photos or room links go into the calendar.</p>
    <select aria-label="Remind me in" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>One week</option><option value={1}>One month</option><option value={12}>One year</option></select>
    <strong>{next.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</strong>
    <div><button className="space-button" onClick={calendar}>Save calendar reminder</button> <a href={"https://calendar.google.com/calendar/render?"+params} target="_blank" rel="noreferrer">Google Calendar ↗</a></div>
    <small>Save the event in your calendar. You can choose an email notification there.</small>
    {days===7&&<EmailReminder invite={invite}/>}
  </details>
}

function EmailReminder({invite}:{invite:string}){
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false);
  const [email,setEmail]=useState(""),[challenge,setChallenge]=useState(""),[code,setCode]=useState("");
  const [sent,setSent]=useState(false),[error,setError]=useState("");
  useEffect(()=>{void fetch("/api/family/reminders").then(r=>r.json()).then(data=>setEnabled(data.enabled===true)).catch(()=>{})},[]);
  if(!enabled)return null;
  if(sent)return <p role="status">One reminder scheduled for next week.</p>;
  async function request(){
    setBusy(true);setError("");
    try{
      const r=await fetch("/api/family/reminders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(challenge?{invite,challenge,code}:{invite,email})});
      if(!r.ok){setError(r.status===429?"Please wait before requesting another code.":challenge?"Check the code or request another after ten minutes.":"Couldn’t send a code. Check your email address.");return}
      const data=await r.json();
      if(data.scheduled)setSent(true);else setChallenge(data.challenge);
    }catch{setError("Couldn’t reach BBTV. Try again.")}
    finally{setBusy(false)}
  }
  return <form onSubmit={e=>{e.preventDefault();void request()}}>
    <p>Optional · Get one email in seven days. Your email goes to our delivery provider and stays out of the room.</p>
    {challenge?<input aria-label="Verification code" required pattern="[0-9]{6}" inputMode="numeric" placeholder="Six-digit code" value={code} onChange={e=>setCode(e.target.value)}/>:<input required type="email" aria-label="Your email" placeholder="Your email" value={email} onChange={e=>setEmail(e.target.value.trim())}/>}
    <button className="space-button" disabled={busy}>{challenge?"Verify and schedule":"Email me a code"}</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
