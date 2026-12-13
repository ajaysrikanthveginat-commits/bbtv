import {useEffect, useRef, useState} from "react";
import {CloudRain, LampDesk, MessageCircle} from "lucide-react";
import type {Mode} from "./protocol";
import "./accent.css";

function Rain(){
  const audio=useRef<AudioContext|null>(null);
  const gain=useRef<GainNode|null>(null);
  const [playing,setPlaying]=useState(false);
  const [volume,setVolume]=useState(18);
  const [error,setError]=useState(false);
  function stop(){
    const ctx=audio.current;
    audio.current=null;
    gain.current=null;
    if(ctx) void ctx.close();
  }
  useEffect(()=>stop,[]);
  async function toggle(){
    if(audio.current){stop();setPlaying(false);return}
    setError(false);
    try{
      const ctx=new AudioContext();
      audio.current=ctx;
      const buffer=ctx.createBuffer(2,ctx.sampleRate*6,ctx.sampleRate);
      for(let c=0;c<2;c++){
        const samples=buffer.getChannelData(c);
        let low=0;
        for(let i=0;i<samples.length;i++){
          const noise=Math.random()*2-1;
          low=.965*low+.035*noise;
          samples[i]=low+noise*.09;
        }
      }
      const source=ctx.createBufferSource();
      source.buffer=buffer;
      source.loop=true;
      const output=ctx.createGain();
      gain.current=output;
      output.gain.value=0;
      output.gain.setTargetAtTime(volume/100,ctx.currentTime,.25);
      source.connect(output).connect(ctx.destination);
      source.start();
      await ctx.resume();
      if(audio.current===ctx)setPlaying(true);
    }catch{stop();setError(true)}
  }
  return <><CloudRain/><button aria-pressed={playing} onClick={toggle}>{playing?"Stop rain":"Play rain"}</button>
    {playing&&<input aria-label="Rain volume" type="range" value={volume} onChange={e=>{
      const v=e.target.valueAsNumber;
      setVolume(v);
      if(gain.current&&audio.current)gain.current.gain.setTargetAtTime(v/100,audio.current.currentTime,.04);
    }}/>}<small>{error?"Audio unavailable":"Only you hear this"}</small></>;
}

const questions=[
  "What made you laugh this week?",
  "Which family recipe should we cook together?",
  "What song takes you straight back home?",
  "What was your first job like?",
  "Which family trip would you repeat?",
  "What did you love doing after school?"
];
export function RoomAccent({mode,sendChat,online}:{mode:Mode;sendChat:(text:string)=>boolean;online:boolean}){
  const [index,setIndex]=useState(0);
  const [dark,setDark]=useState(false);
  const next=()=>setIndex(i=>(i+1)%questions.length);
  return <div className="room-accent" data-dark={dark}>
    {mode==="study"?<Rain/>:mode==="family"?
      <><MessageCircle/><span>{questions[index]}</span><button onClick={next}>Another</button>
        <button disabled={!online} onClick={()=>{if(sendChat(questions[index]))next()}}>Send to chat</button></>:
      <><LampDesk/><button aria-pressed={dark} onClick={()=>setDark(!dark)}>{dark?"Lights up":"Dim lights"}</button><small>Your screen only</small></>}
  </div>;
}
