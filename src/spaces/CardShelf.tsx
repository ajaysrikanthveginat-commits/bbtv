import {useEffect,useRef,useState} from "react";
import type {CardBody,Line,RoomCardData} from "./cards";
import type {Space,RoomRequest} from "./protocol";
import {watchPosition} from "../shared/watch";
import "./shelf.css";

function Pad({lines,change}:{lines:Line[];change?:(lines:Line[])=>void}){
  const active=useRef<number|null>(null),start=useRef(0);
  const [erase,setErase]=useState(false);
  function point(e:React.PointerEvent<SVGSVGElement>):[number,number]{
    const box=e.currentTarget.getBoundingClientRect();
    return [Math.round(Math.min(1,Math.max(0,(e.clientX-box.left)/box.width))*1000),Math.round(Math.min(1,Math.max(0,(e.clientY-box.top)/box.height))*500)];
  }
  return <div>{change&&<button type="button" aria-pressed={erase} onClick={()=>setErase(!erase)}>{erase?"Use pen":"Use eraser"}</button>}
    <svg className="keepsake-paper" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-label={change?"Handwriting pad":"Saved handwriting"} onPointerDown={e=>{
      if(!change||active.current!==null||lines.length>=64)return;
      if(!lines.length)start.current=Date.now();
      active.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);
      change([...lines,{points:[point(e)],erase,at:Math.min(120000,Date.now()-start.current)}]);
    }} onPointerMove={e=>{
      if(!change||active.current!==e.pointerId||!lines.length)return;
      const last=lines[lines.length-1];if(last.points.length>=256)return;
      change([...lines.slice(0,-1),{...last,points:[...last.points,point(e)]}]);
    }} onLostPointerCapture={()=>{active.current=null}}>
      {lines.map((l,i)=><polyline key={i} points={[l.points[0],...l.points].map(p=>p.join(",")).join(" ")} fill="none" stroke={l.erase?"#fff8ea":"#352923"} strokeWidth={l.erase?30:5} strokeLinecap="round" strokeLinejoin="round"/>)}
    </svg></div>;
}
const titles={study:"Teach it back",meet:"Decision card",family:"Family memories",watch:"Scene prediction"};
type Props={space:Space;send:(a:RoomRequest)=>unknown;host:boolean;online:boolean;offset:number};
function Card({card,space,send,host,online,offset}:Props&{card:RoomCardData}){
  const [open,setOpen]=useState(false),[attempt,setAttempt]=useState<Line[]>([]),[count,setCount]=useState(0),[run,setRun]=useState(0),[reply,setReply]=useState(""),[time,setTime]=useState(Date.now);
  useEffect(()=>{if(card.mode!=="watch")return;const timer=setInterval(()=>setTime(Date.now()),500);return()=>clearInterval(timer)},[card.mode]);
  useEffect(()=>{
    if(!open)return;setCount(0);
    let elapsed=0;
    const timers=card.lines.map((l,i)=>{elapsed+=i?Math.min(1200,Math.max(160,l.at-card.lines[i-1].at)):0;return setTimeout(()=>setCount(i+1),elapsed)});
    return()=>timers.forEach(clearTimeout);
  },[run,open,card.id]);
  const locked=card.mode==="watch"&&(card.source!==space.watch.url||watchPosition(space.watch,time+offset)<card.unlock);
  return <article><small>{titles[card.mode]} · {card.author}</small><h3>{card.prompt}</h3>
    {card.mode==="family"&&<>
      {card.createdAt&&<time>{new Date(card.createdAt).toLocaleDateString(undefined,{dateStyle:"long"})}</time>}
      {open&&<button onClick={()=>{
        const link=document.createElement("a");
        const date=card.createdAt?new Date(card.createdAt).toLocaleDateString():"";
        const text=[card.prompt,date,card.author,card.answer,...card.replies.map(r=>r.name+" — "+r.text)].join("\n");
        link.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
        link.download="BBTV-family-story.txt";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      }}>Save story to device</button>}
      {card.photo&&<a href={card.photo} download="BBTV-family-photo.jpg">Download shared photo ↓</a>}
    </>}
    {card.photo&&<img src={card.photo} alt="Photo shared with this family card"/>}
    {card.mode==="study"&&<><label>Your working</label><Pad lines={attempt} change={setAttempt}/></>}
    <button disabled={locked} onClick={()=>{setOpen(true);setRun(run+1)}}>{locked?'Opens at '+Math.floor(card.unlock/60)+'m '+card.unlock%60+'s':open?'Replay card':'Unfold card'}</button>
    {open&&!locked&&<><p>{card.answer}</p>{card.lines.length>0&&<Pad lines={card.lines.slice(0,count)}/>}</>}
    {card.replies.map((r,i)=><p key={i}><b>{r.name}</b> {r.text}</p>)}
    <form onSubmit={e=>{e.preventDefault();if(send({type:"card-reply",id:card.id,text:reply}))setReply("")}}><input aria-label="Your reply" maxLength={140} placeholder="Leave your reply" value={reply} onChange={e=>setReply(e.target.value)}/><button disabled={!online||!reply.trim()}>Reply</button></form>
    {host&&<button disabled={!online} onClick={()=>send({type:"card-remove",id:card.id})}>Remove card</button>}
  </article>;
}
export function CardShelf(props:Props){
  const {space,send,online}=props,mode=space.mode;
  const [prompt,setPrompt]=useState(""),[answer,setAnswer]=useState(""),[lines,setLines]=useState<Line[]>([]),[photo,setPhoto]=useState(""),[unlock,setUnlock]=useState(0),[error,setError]=useState("");
  const [expanded,setExpanded]=useState(false);
  const cards=(space.cards||[]).filter(c=>c.mode===mode);
  async function loadPhoto(file?:File){
    if(!file)return;
    try{const bmp=await createImageBitmap(file);const canvas=document.createElement("canvas"),scale=Math.min(1,480/Math.max(bmp.width,bmp.height));canvas.width=Math.max(1,bmp.width*scale);canvas.height=Math.max(1,bmp.height*scale);canvas.getContext("2d")!.drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();const img=canvas.toDataURL("image/jpeg",.58);if(img.length>70000)throw Error();setPhoto(img);setError("")}catch{setError("Choose a smaller JPEG or PNG photo.")}
  }
  function save(){
    const card:CardBody={mode,prompt,answer,lines,photo,source:mode==="watch"?space.watch.url:"",unlock};
    send({type:"card-save",card});
  }
  const pending=useRef<RoomCardData[]|undefined>(undefined);
  useEffect(()=>{if(pending.current&&cards.some(c=>!pending.current!.some(old=>old.id===c.id)&&c.prompt===prompt&&c.answer===answer)){setPrompt("");setAnswer("");setLines([]);setPhoto("");pending.current=undefined}},[space.cards]);
  return <details className="keepsake" onToggle={e=>setExpanded(e.currentTarget.open)}><summary>{mode==="family"?"Family memories":"Saved for you"} <small>{cards.length?cards.length+" saved":mode==="family"?"Add a photo or story":titles[mode]}</small></summary>
    {expanded && <div className="keepsake-body">{cards.map(card=><Card key={card.id} {...props} card={card}/>)}
    <form onSubmit={e=>{e.preventDefault();pending.current=cards;save()}}><h3>{titles[mode]}</h3>
    <input required aria-label="Card question" placeholder={mode==="meet"?"Which option should we choose?":"Give your card a question or title"} maxLength={140} value={prompt} onChange={e=>setPrompt(e.target.value)}/>
    {mode==="study"&&<><label>Draw the solution for your friend</label><Pad lines={lines} change={setLines}/></>}
    {mode==="family"&&<p>Share only with permission. Anyone in this room can download the photo and story.</p>}
    {mode==="family"&&<label>Family photo <input type="file" accept="image/jpeg,image/png" onChange={e=>void loadPhoto(e.target.files?.[0])}/>{photo&&<img src={photo} alt="Selected family photo"/>}</label>}
    {mode!=="study" && <textarea aria-label="Inside the card" placeholder={mode==="watch"?"Your sealed prediction":"Inside the card"} value={answer} maxLength={300} onChange={e=>setAnswer(e.target.value)}/>}
    {mode==="watch"&&<label>Reveal at movie time (seconds)<input type="number" min={0} max={86400} value={unlock} onChange={e=>setUnlock(Number(e.target.value))}/>{!space.watch.url&&"Choose a movie before saving."}</label>}
    {error&&<p role="alert">{error}</p>}<button disabled={!online||!prompt.trim()||(!answer.trim()&&!lines.length&&!photo)||(mode==="watch"&&!space.watch.url)}>Save for the room</button></form></div>}</details>;
}
