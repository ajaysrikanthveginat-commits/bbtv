export const MAX_MEETING_RECORD_MS=30*60_000;
export const CONSENT_WINDOW_MS=2*60_000;
export type RecordingState={id:string;initiator:string;participants:string[];consented:string[];phase:"consent"|"recording";requestedAt:number;startedAt?:number};
export type RecordingAction={kind:"request"}|{kind:"consent";agree:boolean;session:string}|{kind:"start";session:string}|{kind:"stop";session:string};
export type TranscriptLine={id:string;at:number;name:string;text:string};
export function activeRecording(state:RecordingState|undefined,members:string[],now:number):RecordingState|undefined{
  if(!state)return undefined;
  if(state.participants.length!==members.length||!state.participants.every(id=>members.includes(id)))return undefined;
  if(state.phase==="consent"&&now>=state.requestedAt+CONSENT_WINDOW_MS)return undefined;
  if(state.phase==="recording"&&(state.startedAt===undefined||now>=state.startedAt+MAX_MEETING_RECORD_MS))return undefined;
  return state;
}
export function updateRecording(state:RecordingState|undefined,action:RecordingAction,actor:string,host:string,members:string[],now:number,id:string):RecordingState|undefined{
  if(!action||typeof action!=="object"||!members.includes(actor))throw new Error("Join the meeting first.");
  state=activeRecording(state,members,now);
  if(action.kind==="request"){
    if(actor!==host)throw new Error("Only the host can request recording.");
    if(state)throw new Error("A recording request is already active.");
    return {id,initiator:actor,participants:[...members],consented:[],phase:"consent",requestedAt:now};
  }
  if(!state||action.session!==state.id)throw new Error("That recording request has ended.");
  // Any participant can decline or withdraw, including while recording.
  if(action.kind==="stop")return undefined;
  if(action.kind==="consent"){
    if(typeof action.agree!=="boolean")throw new Error("Choose whether to agree.");
    if(!action.agree)return undefined;
    if(state.phase!=="consent")return state;
    return {...state,consented:[...new Set([...state.consented,actor])]};
  }
  if(action.kind==="start"){
    if(actor!==host||actor!==state.initiator||state.phase!=="consent"||!state.participants.every(p=>state!.consented.includes(p)))throw new Error("Every participant must explicitly agree before the host starts recording.");
    return {...state,phase:"recording",startedAt:now};
  }
  throw new Error("That recording action isn't available.");
}
export function transcriptText(value:unknown):string|undefined{
  if(typeof value!=="string")return undefined;
  const text=value.trim().replace(/\s+/g," ");
  return text&&text.length<=360?text:undefined;
}
