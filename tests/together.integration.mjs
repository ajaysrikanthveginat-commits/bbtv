import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import WebSocket from "ws";

const folder=await mkdtemp(join(tmpdir(),"bbtv-together-"));
const port=3148,sockets=new Set();let processHandle;
async function start(){
  processHandle=spawn(process.execPath,["dist/server.cjs"],{env:{...process.env,NODE_ENV:"production",PORT:String(port),BBTV_DATABASE:join(folder,"spaces.sqlite"),BBTV_TRUST_PROXY_HOPS:"0"},stdio:["ignore","pipe","inherit"]});
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error("Server didn't start")),8000);processHandle.stdout.on("data",d=>{if(String(d).includes("Server listening")){clearTimeout(timeout);resolve();}});processHandle.once("exit",code=>{clearTimeout(timeout);reject(Error(`Server exited ${code}`));});});
}
async function stop(){sockets.forEach(ws=>ws.terminate());sockets.clear();if(processHandle&&processHandle.exitCode===null&&processHandle.signalCode===null){const done=once(processHandle,"exit");processHandle.kill();await done;}}
async function client(){const ws=new WebSocket(`ws://127.0.0.1:${port}/spaces-ws`);sockets.add(ws);await once(ws,"open");return ws;}
function receive(ws,predicate){return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{ws.off("message",message);reject(Error("Expected state did not arrive"));},6000);function message(raw){const e=JSON.parse(raw);if(predicate(e)){clearTimeout(timeout);ws.off("message",message);resolve(e);}}ws.on("message",message);});}
function perform(ws,action,predicate){const pending=receive(ws,predicate);ws.send(JSON.stringify(action));return pending;}
const state=predicate=>e=>e.type==="state"&&predicate(e.space);
const error=e=>e.type==="error";
try{
  await start();
  let owner=await client();const created=await perform(owner,{type:"create",mode:"family",name:"Alex",title:"Family circle"},e=>e.type==="joined");
  const guest=await client();await perform(guest,{type:"join",room:created.inviteCode,name:"Sam"},e=>e.type==="joined");
  assert.match((await perform(guest,{type:"circle-pass"},error)).message,/owner/);
  const pass=(await perform(owner,{type:"circle-pass"},e=>e.type==="circle-pass")).pass;assert.match(pass,/^[a-f0-9]{48}$/);
  assert.match((await perform(guest,{type:"celebration-create",draft:{title:"Surprise",kind:"birthday",at:Date.now()+2500,videoUrl:"https://example.test/surprise.mp4"}},error)).message,/owner/);
  const video="https://example.test/surprise.mp4";
  const scheduled=await perform(owner,{type:"celebration-create",draft:{title:"Birthday",kind:"birthday",at:Date.now()+3000,videoUrl:video}},state(s=>s.celebrations?.length===1));
  const eventId=scheduled.space.celebrations[0].id;
  assert.equal(JSON.stringify(scheduled).includes(video),false);
  assert.match((await perform(owner,{type:"celebration-watch",id:eventId},error)).message,/not available/);
  const revealed=await receive(guest,state(s=>s.celebrations?.[0]?.unlocked===true));assert.equal(revealed.space.celebrations[0].videoUrl,video);
  const watch=await perform(owner,{type:"celebration-watch",id:eventId},state(s=>s.mode==="watch"&&s.watch.url===video));assert.equal(watch.space.watch.playing,false);
  const started=await perform(owner,{type:"game",action:{kind:"start",game:"three-in-a-row"}},state(s=>s.game?.kind==="three-in-a-row"));assert.equal(started.space.game.board.filter(Boolean).length,0);
  assert.match((await perform(guest,{type:"game",action:{kind:"move",cell:0}},error)).message,/move/);
  await perform(owner,{type:"game",action:{kind:"move",cell:0}},state(s=>s.game?.board?.[0]==="X"));
  await perform(guest,{type:"game",action:{kind:"move",cell:4}},state(s=>s.game?.board?.[4]==="O"));
  const quiz=await perform(owner,{type:"game",action:{kind:"start",game:"trivia"}},state(s=>s.game?.kind==="trivia"));assert.equal(quiz.space.game.correct,undefined);
  await perform(owner,{type:"mode",mode:"meet"},state(s=>s.mode==="meet"&&!s.game));
  const request=await perform(owner,{type:"meeting-record",action:{kind:"request"}},state(s=>s.recording?.phase==="consent"));const session=request.space.recording.id;
  assert.match((await perform(owner,{type:"meeting-record",action:{kind:"start",session}},error)).message,/explicitly/);
  await perform(owner,{type:"meeting-record",action:{kind:"consent",agree:true,session}},state(s=>s.recording?.consented.length===1));
  await perform(guest,{type:"meeting-record",action:{kind:"consent",agree:true,session}},state(s=>s.recording?.consented.length===2));
  await perform(owner,{type:"meeting-record",action:{kind:"start",session}},state(s=>s.recording?.phase==="recording"));
  const caption=await perform(guest,{type:"meeting-caption",text:"Let's meet next week"},state(s=>s.transcript?.length===1));assert.equal(caption.space.transcript[0].name,"Sam");
  const newcomer=await client();const cancelled=receive(owner,state(s=>s.members.length===3&&!s.recording));await perform(newcomer,{type:"join",room:pass,name:"Noa"},e=>e.type==="joined");await cancelled;
  await stop();await start();
  const familyMember=await client();const reopened=await perform(familyMember,{type:"join",room:pass,name:"Sam"},state(s=>s.members.length===1));assert.equal(reopened.space.celebrations[0].id,eventId);assert.equal(reopened.space.transcript,undefined);assert.equal(reopened.space.recording,undefined);
  owner=await client();await perform(owner,{type:"join",room:created.room,ownerKey:created.ownerKey,name:"Alex"},state(s=>s.members.some(m=>m.owner)));
  await perform(owner,{type:"mode",mode:"family"},state(s=>s.mode==="family"));
  const rotated=(await perform(owner,{type:"circle-pass"},e=>e.type==="circle-pass")).pass;assert.notEqual(rotated,pass);
  const stranger=await client();assert.match((await perform(stranger,{type:"join",room:pass,name:"Old pass"},error)).message,/invalid/);
  await perform(stranger,{type:"join",room:rotated,name:"New pass"},state(s=>s.members.length===3));
  console.log("PASS: Family Circle persistence and rotation, timed AV reveal, synchronized games, recording consent, attendance cancellation, transcript isolation");
}finally{await stop();await rm(folder,{recursive:true,force:true});}
