import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,Pause,Play,RotateCcw,X} from "lucide-react";
import type {Mode} from "./protocol";
import "./sunset.css";

function Clock({mode}:{mode:Mode}){
  const total=mode==="study"?1500:60;
  const [seconds,setSeconds]=useState(total);
  const [running,setRunning]=useState(false);
  useEffect(()=>{
    if(!running)return;
    const until=Date.now()+seconds*1000;
    const timer=setInterval(()=>{
      const left=Math.max(0,Math.ceil((until-Date.now())/1000));
      setSeconds(left);
      if(!left)setRunning(false);
    },250);
    return ()=>clearInterval(timer);
  },[running]);
  return <div className="try-clock">
    <span>{mode==="study"?"Focus session":"Your speaking turn"}</span>
    <strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</strong>
    <progress value={seconds} max={total}/>
    <div><button disabled={!seconds} onClick={()=>setRunning(!running)}>{running?<Pause/>:<Play/>}{running?"Pause":"Start"}</button>
    <button aria-label="Reset demo timer" onClick={()=>{setRunning(false);setSeconds(total)}}><RotateCcw/></button></div>
  </div>;
}
function Album(){
  const [page,setPage]=useState(0);
  const photos=[["spaces-lounge","Sunday at home"],["rooftop","An evening on the roof"]];
  return <div className="try-album">
    <img src={"/"+photos[page][0]+".webp"} alt={photos[page][1]}/>
    <button onClick={()=>setPage(1-page)}>{photos[page][1]} {page?<ArrowLeft/>:<ArrowRight/>}</button>
  </div>
}
export function TryRoom({mode}:{mode:Mode}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  return <>
    <button className="try-button" onClick={()=>{setOpen(true);dialog.current?.showModal()}}><Play size={15}/> Try {mode[0].toUpperCase()+mode.slice(1)}</button>
    <dialog className="try-demo" ref={dialog} aria-label="Room preview" onClose={()=>setOpen(false)}>
      <header><span>{mode} · Solo preview</span><button aria-label="Close demo" onClick={()=>dialog.current?.close()}><X/></button></header>
      {open&&(mode==="watch"?<video playsInline controls autoPlay muted src="/bbtv-preview.webm"/>:mode==="family"?<Album/>:<Clock key={mode} mode={mode}/>)}
      <a href="#space-setup" onClick={()=>dialog.current?.close()}>Set up this room <ArrowRight size={17}/></a>
    </dialog>
  </>
}
