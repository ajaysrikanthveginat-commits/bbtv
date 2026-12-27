import test from "node:test";
import assert from "node:assert/strict";
import {activeRecording,updateRecording,transcriptText,MAX_MEETING_RECORD_MS,CONSENT_WINDOW_MS} from "../src/spaces/meetingCapture.ts";
const now=1800000000000,members=["host","guest"],id="consent-one";
test("recording requires host request, explicit consent from EVERY attendee, and exact session id",()=>{
  assert.throws(()=>updateRecording(undefined,{kind:"request"},"guest","host",members,now,id),/host/);
  const request=updateRecording(undefined,{kind:"request"},"host","host",members,now,id)!;
  assert.deepEqual(request.consented,[]);
  assert.throws(()=>updateRecording(request,{kind:"start",session:id},"host","host",members,now,id),/explicitly/);
  assert.throws(()=>updateRecording(request,{kind:"consent",agree:true,session:"old"},"guest","host",members,now,id),/ended/);
  const one=updateRecording(request,{kind:"consent",agree:true,session:id},"guest","host",members,now,id)!;
  assert.throws(()=>updateRecording(one,{kind:"start",session:id},"host","host",members,now,id),/explicitly/);
  const all=updateRecording(one,{kind:"consent",agree:true,session:id},"host","host",members,now,id)!;
  assert.throws(()=>updateRecording(all,{kind:"start",session:id},"guest","host",members,now,id),/host/);
  const live=updateRecording(all,{kind:"start",session:id},"host","host",members,now+1,id)!;
  assert.equal(live.phase,"recording");assert.equal(live.startedAt,now+1);
  assert.equal(updateRecording(live,{kind:"consent",agree:false,session:id},"guest","host",members,now+2,id),undefined);
  assert.equal(updateRecording(live,{kind:"stop",session:id},"guest","host",members,now+2,id),undefined);
  assert.equal(activeRecording(live,[...members,"new"],now+2),undefined);
  assert.equal(activeRecording(live,["host"],now+2),undefined);
  assert.equal(activeRecording(live,members,now+1+MAX_MEETING_RECORD_MS),undefined);
  assert.equal(activeRecording(request,members,now+CONSENT_WINDOW_MS),undefined);
});
test("transcript captions are bounded, attributed server-side and normalized",()=>{
  assert.equal(transcriptText("   hi\n there  "),"hi there");assert.equal(transcriptText("x".repeat(361)),undefined);assert.equal(transcriptText("   "),undefined);assert.equal(transcriptText({text:"hello"}),undefined);
});
