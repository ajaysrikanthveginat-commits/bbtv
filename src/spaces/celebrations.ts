import {createHash,randomBytes,randomUUID} from "node:crypto";
import type {DatabaseSync} from "node:sqlite";

export type CelebrationKind="birthday"|"anniversary"|"gathering";
export type CelebrationDraft={title:string;kind:CelebrationKind;at:number;videoUrl?:string};
export type CelebrationView={id:string;title:string;kind:CelebrationKind;at:number;hasVideo:boolean;unlocked:boolean;videoUrl?:string};
type Row={id:string;title:string;kind:CelebrationKind;at:number;video_url:string};
export const familyPassPattern=/^[a-f0-9]{48}$/;
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const YEAR=366*24*60*60_000;
export function validateCelebration(draft:unknown,now=Date.now(),previousUrl=""):CelebrationDraft {
  if(!draft||typeof draft!=="object")throw new Error("Enter the celebration details.");
  const d=draft as Partial<CelebrationDraft>;
  const title=typeof d.title==="string"?d.title.trim():"";
  if(!title||title.length>80||/[\u0000-\u001f\u007f]/.test(title)||!["birthday","anniversary","gathering"].includes(d.kind as string)||typeof d.at!=="number"||!Number.isSafeInteger(d.at)||d.at<=now||d.at>now+2*YEAR)throw new Error("Choose a name, celebration type and future date within two years.");
  let videoUrl=previousUrl;
  if(d.videoUrl!==undefined){
    if(typeof d.videoUrl!=="string"||d.videoUrl.length>4096)throw new Error("Use a direct HTTPS video link.");
    videoUrl=d.videoUrl.trim();
    if(videoUrl){try{const url=new URL(videoUrl);if(url.protocol!=="https:"||url.username||url.password)throw new Error();videoUrl=url.href;if(videoUrl.length>4096)throw new Error();}catch{throw new Error("Use a direct HTTPS video link without credentials.");}}
  }
  return {title,kind:d.kind!,at:d.at,videoUrl};
}
export function celebrationView(row:Row,now:number):CelebrationView {
  const unlocked=now>=row.at;
  return {id:row.id,title:row.title,kind:row.kind,at:row.at,hasVideo:!!row.video_url,unlocked,...(unlocked&&row.video_url?{videoUrl:row.video_url}:{})};
}

/** Pass hashes and unreleased AV URLs stay in SQLite, outside exported room documents. */
export function familyStore(db:DatabaseSync){
  db.exec(`CREATE TABLE IF NOT EXISTS family_circles (room TEXT PRIMARY KEY REFERENCES rooms(id),pass_hash TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS family_celebrations (id TEXT PRIMARY KEY,room TEXT NOT NULL REFERENCES rooms(id),title TEXT NOT NULL,kind TEXT NOT NULL,at INTEGER NOT NULL,video_url TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS family_celebrations_room ON family_celebrations(room,at);`);
  const circle=db.prepare("SELECT 1 FROM family_circles WHERE room=?");
  const roomByPass=db.prepare("SELECT room FROM family_circles WHERE pass_hash=?");
  const setPass=db.prepare("INSERT INTO family_circles(room,pass_hash) VALUES (?,?) ON CONFLICT(room) DO UPDATE SET pass_hash=excluded.pass_hash");
  const list=db.prepare("SELECT id,title,kind,at,video_url FROM family_celebrations WHERE room=? ORDER BY at ASC");
  const get=db.prepare("SELECT id,title,kind,at,video_url FROM family_celebrations WHERE room=? AND id=?");
  const create=db.prepare("INSERT INTO family_celebrations(id,room,title,kind,at,video_url) VALUES (?,?,?,?,?,?)");
  const update=db.prepare("UPDATE family_celebrations SET title=?,kind=?,at=?,video_url=? WHERE room=? AND id=?");
  const remove=db.prepare("DELETE FROM family_celebrations WHERE room=? AND id=?");
  return {
    enabled(room:string){return !!circle.get(room);},
    rotate(room:string){const pass=randomBytes(24).toString("hex");setPass.run(room,digest(pass));return pass;},
    resolve(pass:string){return familyPassPattern.test(pass)?(roomByPass.get(digest(pass)) as {room:string}|undefined)?.room:undefined;},
    list(room:string,now=Date.now()){return (list.all(room) as unknown as Row[]).map(row=>celebrationView(row,now));},
    create(room:string,draft:unknown,now=Date.now()){
      if(!circle.get(room))throw new Error("Create a family circle first.");
      if(list.all(room).length>=20)throw new Error("A circle can save up to 20 celebrations. Remove an old event first.");
      const valid=validateCelebration(draft,now),id=randomUUID();create.run(id,room,valid.title,valid.kind,valid.at,valid.videoUrl||"");return id;
    },
    edit(room:string,id:string,draft:unknown,now=Date.now()){
      const old=get.get(room,id) as Row|undefined;
      if(!old||old.at<=now)throw new Error("Only upcoming celebrations can be edited.");
      const valid=validateCelebration(draft,now,old.video_url);update.run(valid.title,valid.kind,valid.at,valid.videoUrl||"",room,id);
    },
    remove(room:string,id:string){remove.run(room,id);},
    revealedVideo(room:string,id:string,now=Date.now()){
      const row=get.get(room,id) as Row|undefined;
      if(!row||row.at>now||!row.video_url)throw new Error("The surprise video is not available yet.");
      return {url:row.video_url,title:row.title};
    },
  };
}
