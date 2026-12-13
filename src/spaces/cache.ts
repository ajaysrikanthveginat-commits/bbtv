import { roomDocument } from "./documents";
import type { RoomDocument, Space } from "./protocol";
// Ordinary previews are scoped to this page visit. Durable copies are opt-in.
const recent=new Map<string,RoomDocument>();
export async function cacheRoom(space:Space){
  recent.delete(space.id);
  recent.set(space.id,roomDocument(space));
  if(recent.size>6)recent.delete(recent.keys().next().value!);
}
export async function cachedRoom(id:string){return recent.get(id)}
export function clearRecent(){recent.clear()}
export function downloadBackup(document:RoomDocument) {
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:"bbtv-room",document})],{type:"application/json"}));
  const link=window.document.createElement("a");
  link.download="BBTV-room-backup.json";link.href=url;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
