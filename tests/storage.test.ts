import { test } from "node:test";
import assert from "node:assert/strict";
import { validBackup } from "../src/spaces/documents.ts";
import { validCards, type RoomCardData } from "../src/spaces/cards.ts";
import { saveShelf, type Shelf } from "../src/spaces/locker.ts";

const stroke = { id:"line", author:"Sam", color:"#243f34", width:3, points:[[0,0],[1600,1000]] };
const page = { id:"first", title:"Ideas", strokes:[stroke] };
const note = { id:"plan", kind:"question", text:"When?", done:false, author:"Sam", page:"first" };
const doc = { name:"Planning", mode:"study", page:"first", pages:[page], notes:[note] };
const backup = (changes: object) => ({ format:"bbtv-room", document:{...doc,...changes} });
const card: RoomCardData = { id:"idea", author:"Alex", mode:"study", prompt:"Why?", answer:"", source:"",
  photo:"", unlock:0, replies:[], lines:[{at:100,erase:false,points:[[0,0],[1000,1000]]}] };

test("valid room including boundary coordinates and a card", () => {
  assert.ok(validBackup(backup({cards:[card]})));
});
for (const [label, changes] of Object.entries({
  "empty name": {name:" "}, "long name":{name:"a".repeat(65)}, "unknown activity":{mode:"unknown"},
  "missing pages": {pages:[]}, "null page":{pages:[null]}, "duplicate page":{pages:[page,page]},
  "missing active page":{page:"removed"}, "too many pages":{pages:Array(7).fill(page)},
  "long page title":{pages:[{...page,title:"a".repeat(41)}]},
  "duplicate stroke":{pages:[{...page,strokes:[stroke,stroke]}]},
  "invalid ink":{pages:[{...page,strokes:[{...stroke,color:"blue"}]}]},
  "empty line":{pages:[{...page,strokes:[{...stroke,points:[]}]}]},
  "outside board":{pages:[{...page,strokes:[{...stroke,points:[[0,1001]]}]}]},
  "duplicate notes":{notes:[note,note]}, "orphan note":{notes:[{...note,page:"unknown"}]},
  "invalid timestamp":{notes:[{...note,position:NaN}]}, "bad note":{notes:[null]},
  "oversized note":{notes:[{...note,text:"a".repeat(501)}]}, "duplicate cards":{cards:[card,card]}
})) test("reject backup with " + label, () => assert.equal(validBackup(backup(changes)),false));

for (const [label, changes] of Object.entries({
  "blank ID":{id:" "}, "invalid creation date":{createdAt:-1}, "empty prompt":{prompt:" "},
  "oversized answer":{answer:"a".repeat(301)}, "invalid unlock":{unlock:86401},
  "non-family photo":{photo:"data:image/jpeg;base64,AQ=="},
  "oversized reply":{replies:[{name:"Sam",text:"a".repeat(141)}]},
  "too many replies":{replies:Array(13).fill({name:"Sam",text:"Hi"})},
  "invalid line":{lines:[{at:0,erase:false,points:[[1.5,0]]}]},
  "out of order lines":{lines:[card.lines[0],{...card.lines[0],at:50}]}
})) test("reject card with " + label, () => assert.equal(validCards([{...card,...changes}] as RoomCardData[]),false));

test("profile storage rejects a thirteenth room before writing", async () => {
  await assert.rejects(saveShelf({} as Shelf,Array(13).fill(doc)), /12 rooms/);
});
