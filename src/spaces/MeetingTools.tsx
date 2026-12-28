import {useEffect,useRef,useState} from "react";
import {Circle,FileText,Mic,Square,Video} from "lucide-react";
import type {RoomRequest,Space} from "./protocol";
import {prepareMeetingRecorder,recordingSupported,type CaptureSource,type LocalRecorder} from "./localMeetingRecorder";

type Incoming={call:MediaStream;screen:MediaStream};
type Dictation={start:()=>void;stop:()=>void;abort:()=>void;lang:string;interimResults:boolean;continuous:boolean;onresult:((event:{results:ArrayLike<{isFinal:boolean;0:{transcript:string}}> ;resultIndex:number})=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null};
const getDictation=()=>{const w=window as unknown as {SpeechRecognition?:new()=>Dictation;webkitSpeechRecognition?:new()=>Dictation};return w.SpeechRecognition||w.webkitSpeechRecognition;};
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
const formatTime=(at:number)=>new Date(at).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit"});

export function MeetingTools({space,id,host,online,local,remote,send}:{space:Space;id:string;host:boolean;online:boolean;local:Partial<Record<string,MediaStreamTrack>>;remote:Record<string,Incoming>;send:(request:RoomRequest)=>boolean}){
  const recording=space.recording;
  const transcript=space.transcript||[];
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[file,setFile]=useState<Blob|null>(null),[caption,setCaption]=useState(""),[listening,setListening]=useState(false);
  const prepared=useRef<{session:string;recorder:LocalRecorder}|null>(null),preparing=useRef(false),speech=useRef<Dictation|null>(null),mounted=useRef(false);
  const current=useRef({recording,online,id,send});current.current={recording,online,id,send};
  const supported=recordingSupported(),DictationClass=getDictation();
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;prepared.current?.recorder.stop();prepared.current=null;speech.current?.abort();speech.current=null;};},[]);
  // No capture while consent is pending or when the server cancels/replaces the session.
  useEffect(()=>{
    const pending=prepared.current;
    if(pending&&(!online||recording?.id!==pending.session||recording.initiator!==id)){pending.recorder.stop();prepared.current=null;setBusy(false);}
    else if(pending&&recording?.phase==="recording"){pending.recorder.start();setBusy(false);}
    if(!online){speech.current?.abort();speech.current=null;setListening(false);}
  },[recording?.id,recording?.phase,recording?.initiator,online,id]);
  function stop(session:string){send({type:"meeting-record",action:{kind:"stop",session}});prepared.current?.recorder.stop();prepared.current=null;setBusy(false);}
  async function start(){
    if(!recording||recording.phase!=="consent"||recording.initiator!==id||preparing.current)return;
    const session=recording.id;preparing.current=true;setBusy(true);setError("");
    try{
      const sources:CaptureSource[]=space.members.map(member=>({name:member.name,video:member.video?(member.id===id?local.camera:remote[member.id]?.call.getVideoTracks()[0]):undefined,audio:member.audio?(member.id===id?local.audio:remote[member.id]?.call.getAudioTracks()[0]):undefined}));
      const recorder=await prepareMeetingRecorder(sources,blob=>{if(mounted.current)setFile(blob);download(blob,`BBTV-meeting-${new Date().toISOString().replace(/[:.]/g,"-")}.${blob.type.includes("mp4")?"mp4":"webm"}`);},()=>{current.current.send({type:"meeting-record",action:{kind:"stop",session}});if(mounted.current)setError("The recording reached its 30-minute or 200 MB limit and was saved.");},message=>{current.current.send({type:"meeting-record",action:{kind:"stop",session}});if(mounted.current){setError(message);setBusy(false);}});
      if(!mounted.current||!current.current.online||current.current.recording?.id!==session||current.current.recording.phase!=="consent"){recorder.stop();return;}
      prepared.current={session,recorder};setFile(null);
      if(!send({type:"meeting-record",action:{kind:"start",session}})){recorder.stop();prepared.current=null;setError("The meeting disconnected. Recording was not started.");}
    }catch(e){setError(e instanceof Error?e.message:"The recorder could not be prepared.");}
    finally{preparing.current=false;setBusy(false);}
  }
  function dictate(){
    if(!DictationClass||!online)return;
    if(speech.current){speech.current.stop();return;}
    if(!confirm("Use your microphone to draft your own caption? Your browser may send audio to its speech-recognition service. Use headphones; review the text before sharing."))return;
    const recognizer=new DictationClass();speech.current=recognizer;recognizer.lang=navigator.language||"en-IN";recognizer.continuous=false;recognizer.interimResults=false;
    recognizer.onresult=event=>{let words="";for(let i=event.resultIndex;i<event.results.length;i++)if(event.results[i].isFinal)words+=event.results[i][0].transcript+" ";setCaption(previous=>(previous+" "+words).trim().slice(0,360));};
    recognizer.onerror=()=>{setError("Speech recognition is unavailable or microphone permission was denied.");};
    recognizer.onend=()=>{speech.current=null;setListening(false);};
    try{recognizer.start();setListening(true);}catch{speech.current=null;setError("Couldn't start dictation.");}
  }
  const allAgreed=recording?.participants.every(p=>recording.consented.includes(p))||false;
  const agreed=recording?.consented.includes(id)||false;
  return <details className="together-panel meeting-capture" open={!!recording}>
    <summary><Video size={19}/><span>Recording & transcript</span>{recording?.phase==="recording"&&<small className="record-live"><Circle size={10} fill="currentColor"/> Recording</small>}</summary>
    <div className="together-body">
      <section className="capture-section" aria-label="Meeting recording">
        <h3>Meeting recording</h3><p>Record the current camera tiles and microphone audio on the host's device. Everyone must agree. Screen sharing and the whiteboard are not captured. No recording is uploaded to BBTV.</p>
        {!recording?host?<button className="space-button solid" disabled={!online||!supported} onClick={()=>send({type:"meeting-record",action:{kind:"request"}})}><Circle size={15}/> Request recording</button>:<small>The host can ask everyone for permission to record.</small>:
          <div className="capture-consent"><strong role="status">{recording.phase==="recording"?"Meeting is being recorded locally by the host":"Recording requested — waiting for consent"}</strong><div className="consent-list">{space.members.map(m=><span key={m.id}>{m.name} · {recording.consented.includes(m.id)?"Agreed":"Waiting"}</span>)}</div>
            {recording.phase==="consent"&&<div className="together-actions">{!agreed&&<button className="space-button solid" disabled={!online} onClick={()=>send({type:"meeting-record",action:{kind:"consent",agree:true,session:recording.id}})}>I agree to recording</button>}{host&&recording.initiator===id&&<button className="space-button solid" disabled={!online||!allAgreed||busy||!!prepared.current||!supported} onClick={()=>void start()}>Start recording</button>}<button className="space-button" disabled={!online} onClick={()=>stop(recording.id)}>Decline / cancel</button></div>}
            {recording.phase==="recording"&&<button className="space-button" disabled={!online} onClick={()=>stop(recording.id)}><Square size={14}/> Stop recording / withdraw consent</button>}
          </div>}
        {!supported&&host&&<small>This browser does not support local meeting recording. Try a current desktop browser.</small>}
        {file&&<button className="space-button" onClick={()=>download(file,`BBTV-meeting.${file.type.includes("mp4")?"mp4":"webm"}`)}>Download last recording again ({Math.round(file.size/1024)} KB)</button>}
        <small>Recording ends when attendance changes, the meeting closes, consent is withdrawn, or the 30-minute/200 MB limit is reached. Only tracks available when recording starts are captured.</small>
      </section>
      <section className="capture-section" aria-label="Meeting transcript">
        <div className="celebration-heading"><h3><FileText size={16}/> Shared transcript</h3><button className="space-button" disabled={!transcript.length} onClick={()=>download(new Blob([`BBTV meeting: ${space.name}\n\n`,...transcript.map(line=>`[${formatTime(line.at)}] ${line.name}: ${line.text}\n`)],{type:"text/plain;charset=utf-8"}),"BBTV-meeting-transcript.txt")}>Export transcript</button></div>
        <p>Everyone can contribute timestamped captions. Optional dictation drafts only your microphone's speech; it is not automatic full-call transcription. Captions are visible to room attendees, including people who join later, and cleared when the meeting ends or the host clears them.</p>
        <div className="caption-log" role="log" aria-label="Shared transcript lines">{transcript.length?transcript.map(line=><div key={line.id}><small>{formatTime(line.at)} · {line.name}</small><p>{line.text}</p></div>):<small>No captions shared yet.</small>}</div>
        <form onSubmit={e=>{e.preventDefault();if(caption.trim()&&send({type:"meeting-caption",text:caption}))setCaption("");}}><label>Caption or spoken line<textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={360} rows={2} placeholder="Type a line or use dictation, then review before sharing."/></label><div className="together-actions">{DictationClass&&<button type="button" className="space-button" disabled={!online} onClick={dictate}><Mic size={15}/>{listening?"Stop dictation":"Dictate a caption"}</button>}<button className="space-button solid" disabled={!online||!caption.trim()||transcript.length>=300}>Share caption</button>{host&&<button type="button" className="space-button" disabled={!online||!transcript.length} onClick={()=>{if(confirm("Clear the shared transcript? Export it first if you need a copy."))send({type:"meeting-transcript-clear"});}}>Clear transcript</button>}</div></form>
      </section>
      {error&&<p role="alert">{error}</p>}
    </div>
  </details>;
}
