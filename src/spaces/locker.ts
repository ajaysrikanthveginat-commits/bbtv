import {validBackup} from "./documents.ts";
import type {RoomDocument} from "./protocol";

type RecordData={salt:Uint8Array<ArrayBuffer>;iv:Uint8Array<ArrayBuffer>;content:ArrayBuffer;revision:number};
export type Shelf={id:string;key:CryptoKey;salt:Uint8Array<ArrayBuffer>;revision:number;rooms:RoomDocument[]};
const encoder=new TextEncoder();

async function access(id:string,update?:RecordData):Promise<RecordData|undefined>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("bbtv-private-v1",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("profiles");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try{
    return await new Promise<RecordData|undefined>((resolve,reject)=>{
      const tx=db.transaction("profiles",update?"readwrite":"readonly");
      const store=tx.objectStore("profiles"),read=store.get(id);
      read.onsuccess=()=>{
        if(!update)return;
        if((read.result?.revision??0)!==update.revision-1){tx.abort();return}
        store.put(update,id);
      };
      tx.oncomplete=()=>resolve(read.result);
      tx.onabort=()=>reject(new Error("Save failed. Unlock again or check device storage."));
    });
  }finally{db.close()}
}

export async function unlock(profile:string,pass:string,create:boolean):Promise<Shelf>{
  const id=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(profile.trim().normalize("NFC").toLowerCase()))),n=>n.toString(16).padStart(2,"0")).join("");
  const row=await access(id);
  if(create&&row)throw new Error("This profile exists. Unlock it to save another room.");
  const salt=row?.salt??crypto.getRandomValues(new Uint8Array(16));
  const material=await crypto.subtle.importKey("raw",encoder.encode(pass),"PBKDF2",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",iterations:600000,salt},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  if(create)return {key,id,salt,revision:0,rooms:[]};
  try{
    if(!row)throw new Error();
    const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:encoder.encode(id)},key,row.content);
    const rooms=JSON.parse(new TextDecoder().decode(data));
    if(!Array.isArray(rooms)||!rooms.every(document=>validBackup({format:"bbtv-room",document})))throw new Error();
    return {key,id,salt,revision:row.revision,rooms};
  }catch{throw new Error("Couldn’t unlock this profile. Check the device, profile and passphrase.")}
}

export async function saveShelf(shelf:Shelf,rooms:RoomDocument[]){
  if(rooms.length>12)throw new Error("This profile holds 12 rooms. Remove one before saving another.");
  const {key,id,salt}=shelf,iv=crypto.getRandomValues(new Uint8Array(12));
  const content=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(id)},key,encoder.encode(JSON.stringify(rooms)));
  const revision=shelf.revision+1;
  await access(id,{salt,iv,content,revision});
  return {...shelf,revision,rooms};
}
