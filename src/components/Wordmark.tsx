import "./wordmark.css";
export function Wordmark(){
  return <strong className="bb-sign" aria-hidden="true">{[..."BBTV."].map((letter,i)=><b key={i} style={{animationDelay:i*65+"ms"}}>{letter}</b>)}</strong>;
}
