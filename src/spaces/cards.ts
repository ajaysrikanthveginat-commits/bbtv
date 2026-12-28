import { modes, type Mode } from "./protocol.ts";
export type Line = { points: [number,number][]; at:number; erase:boolean };
export interface CardBody { mode:Mode; prompt:string; answer:string; lines:Line[]; photo:string; source:string; unlock:number }
export interface RoomCardData extends CardBody { id:string;createdAt?:number; author:string; replies:{name:string;text:string}[] }
export function validBody(c:CardBody) {
  return !!c && modes.includes(c.mode) && typeof c.prompt==="string" && !!c.prompt.trim() && c.prompt.length<=140 &&
    typeof c.answer==="string" && c.answer.length<=300 && typeof c.photo==="string" &&
    (c.photo==="" || (c.mode==="family" && c.photo.length<=70000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(c.photo))) &&
    typeof c.source==="string" && c.source.length<=4096 && Number.isFinite(c.unlock) && c.unlock>=0 && c.unlock<=86400 &&
    Array.isArray(c.lines) && c.lines.length<=64 && c.lines.every((l,i)=>l && typeof l.erase==="boolean" && Number.isFinite(l.at) && l.at>=0 && l.at<=120000 && (!i||l.at>=c.lines[i-1].at) && Array.isArray(l.points) && l.points.length>0 && l.points.length<=256 && l.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=1000)));
}
export function validCards(cards:RoomCardData[]) {
  return Array.isArray(cards) && cards.length<=8 && new Set(cards.map(card=>card?.id)).size===cards.length && JSON.stringify(cards).length<=500000 && cards.every(c=>validBody(c)&&(c.createdAt===undefined||(Number.isSafeInteger(c.createdAt)&&c.createdAt>0&&c.createdAt<8640000000000000))&&typeof c.id==="string"&&!!c.id.trim()&&c.id.length<=64&&typeof c.author==="string"&&c.author.length<=32&&Array.isArray(c.replies)&&c.replies.length<=12&&c.replies.every(r=>r&&typeof r.name==="string"&&r.name.length<=32&&typeof r.text==="string"&&r.text.length<=140));
}
