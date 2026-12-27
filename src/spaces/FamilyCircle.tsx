import {useEffect,useState} from "react";
import {CalendarDays,Cake,Copy,Gift,Link2,Lock,Play,Users} from "lucide-react";
import type {RoomRequest,Space} from "./protocol";
import type {CelebrationKind,CelebrationView} from "./celebrations";

const kinds:Record<CelebrationKind,string>={birthday:"Birthday",anniversary:"Anniversary",gathering:"Family gathering"};
function localDate(ms:number){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
const stamp=(ms:number)=>new Date(ms).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
const icsText=(value:string)=>value.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
function saveReminder(event:CelebrationView){
  const text=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//BBTV//Celebrations//EN","BEGIN:VEVENT",`UID:${event.id}@bbtv`,`DTSTAMP:${stamp(Date.now())}`,`DTSTART:${stamp(event.at)}`,"DURATION:PT30M",`SUMMARY:${icsText(event.title)}`,"DESCRIPTION:Open your saved BBTV Family Circle invitation. No private invitation or video link is included.","BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:BBTV celebration is coming up","END:VALARM","END:VEVENT","END:VCALENDAR",""];
  const url=URL.createObjectURL(new Blob([text.join("\r\n")],{type:"text/calendar"}));
  const a=document.createElement("a");a.href=url;a.download="BBTV-celebration.ics";a.click();setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
function countdown(ms:number){const total=Math.max(0,Math.ceil(ms/1000));const days=Math.floor(total/86400),hours=Math.floor(total%86400/3600),mins=Math.floor(total%3600/60);return [days?`${days}d`:null,`${hours}h`,`${mins}m`,`${total%60}s`].filter(Boolean).join(" ");}

export function FamilyCircle({space,owner,host,online,offset,persistent,pass,ownerKey,send}:{space:Space;owner:boolean;host:boolean;online:boolean;offset:number;persistent:boolean;pass:string;ownerKey:string;send:(request:RoomRequest)=>boolean}){
  const [now,setNow]=useState(Date.now),[editing,setEditing]=useState<string|null>(null),[form,setForm]=useState(false);
  const [title,setTitle]=useState(""),[kind,setKind]=useState<CelebrationKind>("birthday"),[date,setDate]=useState(""),[url,setUrl]=useState(""),[clearVideo,setClearVideo]=useState(false),[notice,setNotice]=useState("");
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
  const events=space.celebrations||[];
  const sorted=[...events].sort((a,b)=>Number(a.unlocked)-Number(b.unlocked)||a.at-b.at);
  const link=pass?`${location.origin}/spaces#circle=${pass}`:"";
  function newEvent(event?:CelebrationView){setEditing(event?.id||null);setTitle(event?.title||"");setKind(event?.kind||"birthday");setDate(localDate(event?.at||Date.now()+3600_000));setUrl("");setClearVideo(false);setNotice("");setForm(true);}
  async function copy(value:string,label:string){try{await navigator.clipboard.writeText(value);setNotice(label+" copied.");}catch{setNotice("Couldn't copy. Select and copy the text manually.");}}
  return <details className="together-panel" open={!!space.circleEnabled}>
    <summary><Users size={19}/><span>Family Circle</span>{space.circleEnabled&&<small>{events.length} celebration{events.length===1?"":"s"}</small>}</summary>
    <div className="together-body">
      {!space.circleEnabled?<><p>Create a reusable private invitation so your family can return even after everyone leaves. Use a dedicated room for your family; the circle shares that room's saved content.</p>{owner?<button className="space-button solid" disabled={!online} onClick={()=>send({type:"circle-pass"})}><Link2 size={16}/> Create family circle</button>:<p>The room owner can create a circle.</p>}</>:<>
        {!persistent&&<p className="together-warning">This server is using temporary storage. Family invitations and celebrations may be lost if it restarts.</p>}
        <p>Keep the circle link private. Anyone with it can return and view shared room content.</p>
        {owner&&<div className="circle-access">
          {link&&<label>Reusable family invitation<div className="circle-copy"><input readOnly value={link} onFocus={e=>e.target.select()}/><button className="space-button" onClick={()=>void copy(link,"Family invitation")}><Copy size={16}/> Copy</button></div></label>}
          <button className="space-button" disabled={!online} onClick={()=>{if(confirm("Generate a new family invitation? Previous family links will stop opening this circle; people already in the live room can stay."))send({type:"circle-pass"})}}>{link?"Rotate invitation":"Generate replacement invitation"}</button>
          {ownerKey&&<details className="owner-recovery"><summary><Lock size={14}/> Save private owner access</summary><p>Save this room ID and owner key somewhere private. Enter the room ID and key using Reclaim ownership on the join form. Never share the key with family members.</p><label>Permanent room ID<input readOnly value={space.id} onFocus={e=>e.target.select()}/></label><label>Private owner key<input readOnly type="password" value={ownerKey}/></label><button className="space-button" onClick={()=>void copy(space.id+"\n"+ownerKey,"Private owner access")}>Copy owner access</button></details>}
        </div>}
        {!owner&&<small>Use your saved family link for future gatherings. The live invitation still expires when the room empties.</small>}
        <div className="celebration-heading"><div><h3>Celebrations</h3><small>Dates are shown in your device's time zone.</small></div>{owner&&<button className="space-button solid" disabled={!online} onClick={()=>newEvent()}><CalendarDays size={15}/> Plan event</button>}</div>
        {form&&owner&&<form className="celebration-form" onSubmit={e=>{e.preventDefault();const at=new Date(date).getTime();if(!Number.isFinite(at)||at<=Date.now()+offset){setNotice("Choose a future date and time.");return;}const draft={title,kind,at,videoUrl:clearVideo?"":url.trim()||undefined};if(send(editing?{type:"celebration-edit",id:editing,draft}:{type:"celebration-create",draft})){setForm(false);setNotice("");}}}>
          <label>Celebration name<input required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Grandma's birthday"/></label>
          <div className="celebration-fields"><label>Occasion<select value={kind} onChange={e=>setKind(e.target.value as CelebrationKind)}>{Object.entries(kinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Reveal date and time<input type="datetime-local" required value={date} onChange={e=>setDate(e.target.value)}/></label></div>
          <label>Surprise AV video (optional)<input type="url" maxLength={4096} value={url} disabled={clearVideo} onChange={e=>setUrl(e.target.value)} placeholder="Direct HTTPS MP4 or WebM link"/></label>
          {editing&&<label className="celebration-check"><input type="checkbox" checked={clearVideo} onChange={e=>setClearVideo(e.target.checked)}/> Remove scheduled video</label>}
          <small>{editing?"Leave the link blank to retain the existing video. ":""}The link is withheld from attendees until the reveal. Use a video you have permission to share.</small>
          <div className="together-actions"><button className="space-button solid" disabled={!online}>{editing?"Save changes":"Schedule celebration"}</button><button type="button" className="space-button" onClick={()=>setForm(false)}>Cancel</button></div>
        </form>}
        {!events.length&&<p>No celebrations planned yet.</p>}
        <div className="celebrations-list">{sorted.map(event=><article className="celebration-item" key={event.id}><div className="celebration-icon">{event.kind==="birthday"?<Cake size={22}/>:<Gift size={22}/>}</div><div className="celebration-content"><span>{kinds[event.kind]}</span><h4>{event.title}</h4><time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time>{!event.unlocked?<p><Lock size={13}/> {event.hasVideo?"Surprise unlocks in ":"Starts in "}{countdown(event.at-now-offset)}</p>:<p role="status">{event.hasVideo?"Surprise is ready!":"It's celebration time!"}</p>}<div className="together-actions">{!event.unlocked&&<button className="space-button" onClick={()=>saveReminder(event)}><CalendarDays size={14}/> Calendar reminder</button>}{event.unlocked&&event.hasVideo&&host&&<button className="space-button solid" disabled={!online||!!space.presenter} onClick={()=>send({type:"celebration-watch",id:event.id})}><Play size={14}/> Watch together</button>}{event.unlocked&&event.hasVideo&&!host&&<small>The host can start the video.</small>}{owner&&!event.unlocked&&<button className="space-button" disabled={!online} onClick={()=>newEvent(event)}>Edit</button>}{owner&&<button className="space-button" disabled={!online} onClick={()=>{if(confirm("Remove this celebration?"))send({type:"celebration-remove",id:event.id})}}>Remove</button>}</div></div></article>)}</div>
      </>}
      {notice&&<p role="status">{notice}</p>}
    </div>
  </details>;
}
