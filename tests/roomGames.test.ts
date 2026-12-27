import test from "node:test";
import assert from "node:assert/strict";
import {gameView,updateGame,type RoomGame} from "../src/spaces/roomGames.ts";
const members=[{id:"a",name:"Alex"},{id:"b",name:"Sam"},{id:"c",name:"Noa"}];
test("three in a row is host-started, turn-based, rejects spectators and occupied cells, and detects wins",()=>{
  assert.throws(()=>updateGame(undefined,{kind:"start",game:"three-in-a-row"},"b",false,members),/host/);
  let game=updateGame(undefined,{kind:"start",game:"three-in-a-row"},"a",true,members);
  assert.equal(game?.kind,"three-in-a-row");
  const move=(id:string,cell:number)=>updateGame(game,{kind:"move",cell},id,id==="a",members);
  assert.throws(()=>move("b",0),/move/);
  assert.throws(()=>move("c",0),/move/);
  game=move("a",0);assert.throws(()=>move("b",0),/move/);
  game=move("b",3);game=move("a",1);game=move("b",4);game=move("a",2);
  assert.equal(game?.kind==="three-in-a-row"&&game.winner,0);
  assert.throws(()=>move("b",5),/move/);
});
test("trivia hides answers, locks each vote, scores once, and advances all five rounds",()=>{
  let game=updateGame(undefined,{kind:"start",game:"trivia"},"a",true,members,()=>0.5)!;
  const act=(id:string,action:Parameters<typeof updateGame>[1])=>{game=updateGame(game,action,id,id==="a",members)!;};
  for(let round=1;round<=5;round++){
    let view=gameView(game)!;assert.equal(view.kind,"trivia");if(view.kind!=="trivia")throw Error();
    assert.equal(view.round,round);assert.equal(view.correct,undefined);assert.equal(view.answers,undefined);assert.equal("order" in view,false);
    act("a",{kind:"answer",choice:0});assert.throws(()=>act("a",{kind:"answer",choice:1}),/answer/);
    assert.throws(()=>act("b",{kind:"reveal"}),/host/);
    act("b",{kind:"answer",choice:1});act("c",{kind:"answer",choice:2});
    view=gameView(game)!;if(view.kind!=="trivia")throw Error();assert.equal(view.revealed,true);assert.equal(typeof view.correct,"number");
    const scores={...view.scores};act("a",{kind:"reveal"});assert.deepEqual((gameView(game) as typeof view).scores,scores);
    if(round<5)act("a",{kind:"next"});else assert.equal(view.finished,true);
  }
});
test("games require current members; board pauses for a disconnected player",()=>{
  const game=updateGame(undefined,{kind:"start",game:"three-in-a-row"},"a",true,members) as RoomGame;
  assert.throws(()=>updateGame(game,{kind:"move",cell:0},"a",true,[members[0],members[2]]),/move/);
  assert.throws(()=>updateGame(game,{kind:"close"},"stranger",true,members),/join/i);
  assert.equal(updateGame(game,{kind:"close"},"a",true,members),undefined);
});
