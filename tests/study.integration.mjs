import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

const directory = await mkdtemp(join(tmpdir(), "bbtv-spaces-"));
const sockets = new Set();
let server;
const port = 3159;

async function start() {
  server = spawn(process.execPath, ["dist/server.cjs"], {
    env: { ...process.env, NODE_ENV: "production", PORT: String(port), BBTV_DATABASE: join(directory, "spaces.sqlite"), BBTV_BACKUP_INTERVAL_MS:"1000" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server did not start")), 25000);
    server.stdout.on("data", bytes => {
      if (String(bytes).includes("Server listening")) { clearTimeout(timer); resolve(); }
    });
    server.once("error", error => { clearTimeout(timer); reject(error); });
  });
}

async function stop() {
  sockets.forEach(socket => socket.terminate());
  sockets.clear();
  if (server && server.exitCode === null && server.signalCode === null) {
    const ended = once(server, "exit");
    server.kill();
    await ended;
  }
}

async function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/spaces-ws`);
  sockets.add(ws);
  await once(ws, "open");
  return ws;
}
function receive(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.off("message", message); reject(new Error("Room did not emit the expected update")); }, 4000);
    function message(raw) {
      const event = JSON.parse(raw);
      if (predicate(event)) { clearTimeout(timer); ws.off("message", message); resolve(event); }
    }
    ws.on("message", message);
  });
}
function perform(ws, action, predicate) {
  const result = receive(ws, predicate);
  ws.send(JSON.stringify(action));
  return result;
}
try {
  await start();
  let host = await client();
  const initial = await perform(host, { type:"create", title:"Study group", name:"Alex", mode:"study" }, event => event.type === "joined");

  const guest=await client();
  const join={type:"join", room:initial.inviteCode,name:"Sam"};
  const member=await perform(guest,join,e=>e.type==="joined");
  const startStudy={type:"study-start",goal:"Explain a queue",minutes:5};
  const error=e=>e.type==="error";
  for(const request of [startStudy,{type:"lock",value:true},{type:"remove-member",id:initial.id}]){
    assert.match((await perform(guest,request,error)).message,/hosting/);
  }
  const started=await perform(host,startStudy,e=>e.type==="state"&&e.space.study);
  const study=started.space.study;
  assert.equal(study.minutes,5);
  const denied=await client();
  await perform(host,{type:"lock",value:true},e=>e.type==="state"&&e.space.locked);
  assert.match((await perform(denied,join,error)).message,/locked/);
  const closed=once(guest,"close");
  host.send(JSON.stringify({type:"remove-member",id:member.id}));
  assert.equal((await closed)[0],4003);
  assert.match((await perform(denied,{...join,resumeKey:member.resumeKey},error)).message,/locked/);
  await stop();
  await start();
  const owner=await client();
  const recover={type:"join",room:initial.room,name:"Alex",ownerKey:initial.ownerKey};
  const recovered=await perform(owner,recover,e=>e.type==="state");
  assert.deepEqual(recovered.space.study,study);
  const recap={type:"study-recap",session:study.id,explanation:"First in, first out."};
  await perform(owner,recap,e=>e.type==="state"&&e.space.study.finished);
  await perform(owner,recap,error);
  await stop();
  await start();
  const reopened=await perform(await client(),recover,e=>e.type==="state");
  assert.equal(reopened.space.notes.length,1);
  assert.match(reopened.space.notes[0].text,/First in, first out/);
  console.log("Study, host permissions, removal, lock and two restarts passed");
} finally {
  await stop();
  await rm(directory,{recursive:true,force:true});
}
