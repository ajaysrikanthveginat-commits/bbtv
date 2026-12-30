import {useEffect,useState} from "react";
import type {RoomRequest,Space} from "./protocol";
import {readLocal} from "./useRoom";

type Props={space:Space;online:boolean;send:(a:RoomRequest)=>boolean};
export function StudyPlan({space,online,send,host,offset}:Props & {host:boolean;offset:number}){
 const [goal,setGoal]=useState("");
 const [minutes,setMinutes]=useState(25);
 const [answer,setAnswer]=useState("");
 const [now,setNow]=useState(Date.now);
 const study=space.study;
 const active=study&&!study.finished;
 const remaining=study?Math.max(0,Math.ceil((study.ends-now-offset)/1000)):0;
 useEffect(()=>{
   setAnswer("");setGoal("");setNow(Date.now());
 },[study?.id]);
 useEffect(()=>{
   if(!active||!remaining)return;
   const timer=setInterval(()=>setNow(Date.now()),1000);
   return ()=>clearInterval(timer);
 },[active,remaining>0]);
 const recap=space.notes.slice().reverse().find(n=>n.text.startsWith("Study recap • "));
 return <section className="session-plan" aria-label="Study session">
  {active?<><strong>{study.goal}</strong>
   <p><time role="timer">{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</time> {remaining?"left":"Time to explain"}</p>
   <strong>Teach it back</strong>
   <p>Without looking at your notes, explain the idea to a friend. Give one example.</p>
   {host?<form onSubmit={e=>{e.preventDefault();send({type:"study-recap",session:study.id,explanation:answer})}}>
    <textarea aria-label="Group explanation" rows={3} placeholder="What did we learn?" required maxLength={330} value={answer} onChange={e=>setAnswer(e.target.value)}/>
    <button className="space-button solid" disabled={!online||!answer.trim()}>Save recap</button>
   </form>:<p>Take turns explaining. Your host saves the group recap.</p>}
  </>:<>
   {recap&&<details open><summary>Last recap</summary><p>{recap.text}</p></details>}
   {host?<form onSubmit={e=>{e.preventDefault();send({type:"study-start",goal,minutes})}}>
    <label>Study goal<input required maxLength={110} value={goal} placeholder="Explain binary search" onChange={e=>setGoal(e.target.value)}/></label>
    <label>Focus time<select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[5,15,25,45].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
    <button className="space-button solid" disabled={!online||!goal.trim()}>Start session</button>
   </form>:<p>Your host can set a shared goal and timer.</p>}
  </>}
 </section>
}

export function HostTools({space,online,send,owner}:Props & {owner:boolean}){
 return <details className="moderation">
  <summary>Host controls {space.locked?"· Locked":""}</summary>
  <p>Locking stops new guests. Removing a guest also locks the room until you unlock it or everyone leaves.</p>
  <button className="space-button" disabled={!online} onClick={()=>send({type:"lock",value:!space.locked})}>{space.locked?"Unlock room":"Lock room"}</button>
  {space.members.filter(m=>m.id!==space.host&&!m.owner).map(m=><button key={m.id} className="space-button" disabled={!online} onClick={()=>{
    if(confirm("Remove "+m.name+" and lock the room?"))send({type:"remove-member",id:m.id});
  }}>Remove {m.name}</button>)}
  {owner&&<details><summary>Private recovery details</summary>
    <p>Keep these private. To reopen this room after a restart, enter the permanent room ID under Join by link, then use Reclaim ownership. Requires the original server database.</p>
    <label>Permanent room ID<input readOnly value={space.id} onFocus={e=>e.target.select()}/></label>
    <label>Private owner key<input readOnly type="password" autoComplete="off" value={readLocal("bbtv.owner."+space.id)} onFocus={e=>e.target.select()}/></label>
    <button className="space-button" onClick={()=>{
      const key=readLocal("bbtv.owner."+space.id);
      if(!key)return;
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob(["Private BBTV owner recovery. Never share this file.\nRoom ID: "+space.id+"\nOwner key: "+key+"\n"],{type:"text/plain"}));
      a.download="BBTV-private-recovery.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }}>Download private key and ID</button>
  </details>}
 </details>
}
