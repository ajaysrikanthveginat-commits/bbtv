import {MAX_MEETING_RECORD_MS} from "./meetingCapture";

export type CaptureSource={name:string;video?:MediaStreamTrack;audio?:MediaStreamTrack};
export type LocalRecorder={start:()=>void;stop:()=>void};
const MAX_BYTES=200*1024*1024;
export function recordingSupported(){return typeof MediaRecorder!=="undefined"&&typeof AudioContext!=="undefined"&&typeof HTMLCanvasElement.prototype.captureStream==="function";}

/** Prepare only consenting participants' current call tracks. No screen/system capture. */
export async function prepareMeetingRecorder(sources:CaptureSource[],onFile:(file:Blob)=>void,onLimit:()=>void,onFailure:(message:string)=>void):Promise<LocalRecorder>{
  if(!recordingSupported())throw new Error("Meeting recording is not supported by this browser.");
  if(!sources.some(s=>s.audio?.readyState==="live"||s.video?.readyState==="live"))throw new Error("Enable at least one meeting camera or microphone first.");
  const audio=new AudioContext();
  const canvas=document.createElement("canvas");canvas.width=960;canvas.height=540;
  const ctx=canvas.getContext("2d");if(!ctx){void audio.close();throw new Error("Couldn't create the recording canvas.");}
  const attached:HTMLVideoElement[]=[];
  let stream:MediaStream|undefined,recorder:MediaRecorder|undefined,frame=0,timer:ReturnType<typeof setTimeout>|undefined;
  let stopped=false,started=false,total=0,limited=false;
  const chunks:Blob[]=[];
  function dispose(){
    cancelAnimationFrame(frame);if(timer)clearTimeout(timer);
    for(const video of attached){video.pause();video.srcObject=null;}
    stream?.getTracks().forEach(track=>track.stop());
    if(audio.state!=="closed")void audio.close().catch(()=>{});
  }
  try{
    await audio.resume();
    if(audio.state!=="running")throw new Error("Your browser did not allow the recording audio mixer.");
    const mixer=audio.createMediaStreamDestination();
    const audioTracks=[...new Set(sources.map(s=>s.audio).filter((t):t is MediaStreamTrack=>!!t&&t.readyState==="live"))];
    for(const track of audioTracks){const input=audio.createMediaStreamSource(new MediaStream([track]));const gain=audio.createGain();gain.gain.value=1/Math.max(1,audioTracks.length);input.connect(gain).connect(mixer);}
    const videos=sources.map(source=>{
      if(!source.video||source.video.readyState!=="live")return null;
      const video=document.createElement("video");video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([source.video]);attached.push(video);void video.play().catch(()=>{});return video;
    });
    function paint(){
      ctx!.fillStyle="#182d29";ctx!.fillRect(0,0,960,540);
      const columns=sources.length===1?1:2,rows=Math.ceil(sources.length/columns),w=960/columns,h=540/rows;
      sources.forEach((source,i)=>{
        const x=(i%columns)*w,y=Math.floor(i/columns)*h,video=videos[i];
        ctx!.fillStyle=i%2?"#334d43":"#294238";ctx!.fillRect(x+4,y+4,w-8,h-8);
        if(video&&video.readyState>=2&&source.video?.enabled&&source.video.readyState==="live"&&video.videoWidth&&video.videoHeight){
          const scale=Math.min((w-8)/video.videoWidth,(h-8)/video.videoHeight),vw=video.videoWidth*scale,vh=video.videoHeight*scale;
          ctx!.drawImage(video,x+(w-vw)/2,y+(h-vh)/2,vw,vh);
        }else{ctx!.fillStyle="#eac991";ctx!.font="bold 48px system-ui";ctx!.textAlign="center";ctx!.fillText(source.name.slice(0,1).toUpperCase(),x+w/2,y+h/2+15);}
        ctx!.fillStyle="#142720e6";ctx!.fillRect(x+10,y+h-40,w-20,30);ctx!.fillStyle="#fff8e9";ctx!.font="16px system-ui";ctx!.textAlign="left";ctx!.fillText(source.name,x+20,y+h-20,w-40);
      });
      if(started&&!stopped)frame=requestAnimationFrame(paint);
    }
    paint();stream=new MediaStream([...canvas.captureStream(15).getVideoTracks(),...mixer.stream.getAudioTracks()]);
    const mime=["video/webm;codecs=vp8,opus","video/webm","video/mp4"].find(value=>MediaRecorder.isTypeSupported(value));
    recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:900_000,audioBitsPerSecond:96_000});
    recorder.ondataavailable=event=>{
      if(event.data.size&&total+event.data.size<=MAX_BYTES){chunks.push(event.data);total+=event.data.size;}
      else if(event.data.size&&!limited){limited=true;onLimit();stop();}
    };
    recorder.onstop=()=>{const file=new Blob(chunks,{type:recorder?.mimeType||"video/webm"});dispose();if(file.size)onFile(file);};
    recorder.onerror=()=>{onFailure("The browser stopped the recorder.");stop();};
    function stop(){if(stopped)return;stopped=true;if(timer)clearTimeout(timer);cancelAnimationFrame(frame);if(recorder&&recorder.state!=="inactive")recorder.stop();else dispose();}
    return {start(){if(started||stopped)return;try{recorder!.start(1000);started=true;paint();timer=setTimeout(()=>{onLimit();stop();},MAX_MEETING_RECORD_MS);}catch{stop();onFailure("Couldn't start the meeting recorder.");}},stop};
  }catch(error){dispose();throw error;}
}
