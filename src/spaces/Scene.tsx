import type {Mode} from "./protocol";
import {useId} from "react";

export function Scene({mode}:{mode:Mode}){
  const id=useId();
  if(mode==="family")return <span className="scene sofa" aria-hidden="true"/>;
  return <svg className="scene" viewBox="0 0 800 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {mode==="study"?<>
      <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="#82b5af"/><stop offset="1" stopColor="#ffe3ae"/></linearGradient></defs>
      <rect width="800" height="170" fill={`url(#${id})`}/>
      <circle cx="522" cy="81" r="42" fill="#fff2bc"/>
      {[60,76,92].map(r=><circle key={r} cx="522" cy="81" r={r} fill="none" stroke="#fff6d855"/>)}
      <path fill="#739889" d="M0 116L242 51 317 77 372 45 498 113 603 64 667 91 770 30 800 41V170H0Z"/>
      <path fill="#437369" d="M0 40Q322 46 483 144Q550 95 800 61V170H0Z"/>
      <path fill="#1a4a41" d="M0 0 Q350 80 503 170 Q673 105 800 94V170H0Z"/>
      {Array.from({length:36},(_,i)=>{
        const x=600+i*6, y=150-(x-600)*.27, h=13+(i*19)%39;
        return <path key={i} fill="#1a4a41" d={`M${x} ${y}l7 -${h} 7 ${h}Z`}/>
      })}
      <path d="M450 34q6 0 9 5q4-6 10-6m-39 15q5 0 7 4q3-4 7-5" fill="none" stroke="#264c46" strokeWidth="2"/>
    </>:mode==="meet"?<>
      <rect width="800" height="170" fill="#223656"/>
      {Array.from({length:35},(_,i)=><path key={i} d="M240 180Q470 -178 535 124T860 -95" fill="none" stroke={i%6?"#78b4ea":"#ffe2a4"} strokeWidth={i%6?1:2} transform={`translate(${i*7} ${-i*2})`}/>)}
    </>:<>
      <rect width="800" height="170" fill="#281321"/>
      {Array.from({length:32},(_,i)=><ellipse key={i} cx="510" cy="85" rx={30+i*9} ry={20+i*6} fill="none" stroke={i%2?"#e96544":"#913641"} strokeWidth={1+i*.12} transform="rotate(-22 510 85)"/>)}
      <path d="M502 69l25 16-25 16z" fill="#ffdea1"/>
    </>}
  </svg>;
}
