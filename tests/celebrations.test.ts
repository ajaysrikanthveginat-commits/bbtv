import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {familyStore,validateCelebration} from "../src/spaces/celebrations.ts";
const now=1_800_000_000_000;
test("family passes are reusable and rotatable; DB holds only their hashes",()=>{
  const db=new DatabaseSync(":memory:");
  try{db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY); INSERT INTO rooms VALUES('room'),('other');");const family=familyStore(db);
    const first=family.rotate("room");assert.match(first,/^[a-f0-9]{48}$/);assert.equal(family.resolve(first),"room");
    assert.equal(familyStore(db).resolve(first),"room");assert.equal(JSON.stringify(db.prepare("SELECT * FROM family_circles").all()).includes(first),false);
    const replacement=family.rotate("room");assert.notEqual(first,replacement);assert.equal(family.resolve(first),undefined);assert.equal(family.resolve(replacement),"room");
  }finally{db.close();}
});
test("surprise URLs stay private until server time, with room isolation and validated editing",()=>{
  const db=new DatabaseSync(":memory:");
  try{db.exec("CREATE TABLE rooms(id TEXT PRIMARY KEY); INSERT INTO rooms VALUES('room'),('other');");const family=familyStore(db);family.rotate("room");family.rotate("other");
    const video="https://example.test/surprise.mp4";const at=now+60_000;
    const id=family.create("room",{title:"Birthday",kind:"birthday",at,videoUrl:video},now);
    assert.equal(family.list("room",at-1)[0].unlocked,false);assert.equal(JSON.stringify(family.list("room",at-1)).includes(video),false);
    assert.throws(()=>family.revealedVideo("room",id,at-1),/not available/);assert.throws(()=>family.revealedVideo("other",id,at),/not available/);
    family.edit("room",id,{title:"Birthday party",kind:"birthday",at:at+1000},now);
    assert.equal(family.list("room",at)[0].unlocked,false);
    assert.equal(family.revealedVideo("room",id,at+1000).url,video);
    assert.equal(family.list("room",at+1000)[0].videoUrl,video);
    assert.throws(()=>family.edit("room",id,{title:"Late",kind:"birthday",at:at+2000},at+1000),/upcoming/);
    assert.deepEqual(family.list("other",at),[]);family.remove("other",id);assert.equal(family.list("room",at).length,1);
    family.remove("room",id);assert.deepEqual(family.list("room",at),[]);
  }finally{db.close();}
});
test("celebration input rejects invalid URLs/dates and permits no video",()=>{
  const draft={title:"Family reunion",kind:"gathering",at:now+1000};
  assert.equal(validateCelebration(draft,now).videoUrl,"");
  for(const videoUrl of ["javascript:alert(1)","http://example.test/a.mp4","https://name:secret@example.test/a.mp4"])assert.throws(()=>validateCelebration({...draft,videoUrl},now),/HTTPS/);
  assert.throws(()=>validateCelebration({...draft,at:now-1},now),/future/);
});
