import {Gamepad2,Trophy,RotateCcw} from "lucide-react";
import type {RoomRequest,Space} from "./protocol";
import type {GameAction} from "./roomGames";

export function GameNight({space,own,host,online,send}:{space:Space;own:string;host:boolean;online:boolean;send:(request:RoomRequest)=>boolean}){
  const game=space.game;
  const act=(action:GameAction)=>send({type:"game",action});
  const ready=online&&space.members.length>=2;
  return <details className="together-panel game-night" open={!!game}>
    <summary><Gamepad2 size={20}/><span>Game night</span>{game&&<small>{game.kind==="trivia"?"Family trivia":"Three in a row"}</small>}</summary>
    {!game?<div className="together-body"><p>Take a break without leaving the call.</p>{host?<div className="game-choices">
      <button className="game-choice" disabled={!ready} onClick={()=>act({kind:"start",game:"three-in-a-row"})}><strong>Three in a row</strong><span>Two players · classic strategy</span><b aria-hidden="true">× ○ ×</b></button>
      <button className="game-choice" disabled={!ready} onClick={()=>act({kind:"start",game:"trivia"})}><strong>Family trivia</strong><span>2–4 players · five questions</span><b aria-hidden="true">?</b></button>
    </div>:<p>Your host can start a game.</p>}{host&&!ready&&<small>Invite another participant to begin.</small>}</div>:
    <div className="together-body">
      {game.kind==="three-in-a-row"?<>
        <div className="game-scores">{game.players.map((p,i)=><div key={p.id} className={game.winner===null&&game.turn===i?"game-current":""}><b>{i===0?"×":"○"}</b><span>{p.name}{p.id===own?" (you)":""}</span></div>)}</div>
        <p role="status">{game.winner==="draw"?"It's a draw!":game.winner!==null?`${game.players[game.winner].name} wins!`:game.players.some(p=>!space.members.some(m=>m.writer===p.id))?"Waiting for a player to reconnect.":game.players[game.turn].id===own?"Your turn":"Waiting for "+game.players[game.turn].name}</p>
        <div className="three-board" role="group" aria-label="Three in a row board">{game.board.map((cell,i)=><button key={i} className={cell?"mark-"+cell:""} aria-label={`Row ${Math.floor(i/3)+1}, column ${i%3+1}: ${cell||"empty"}`} disabled={!online||game.winner!==null||!!cell||game.players[game.turn].id!==own||game.players.some(p=>!space.members.some(m=>m.writer===p.id))} onClick={()=>act({kind:"move",cell:i})}>{cell==="X"?"×":cell==="O"?"○":""}</button>)}</div>
      </>:<>
        <div className="game-scores">{game.players.map(p=><div key={p.id}><span>{p.name}{p.id===own?" (you)":""}</span><strong>{game.scores[p.id]} pts</strong></div>)}</div>
        <div className="quiz-question"><small>Question {game.round} of {game.total}</small><h3>{game.question}</h3>
          <div className="quiz-options">{game.options.map((option,i)=><button key={i} disabled={!online||game.revealed||game.answered.includes(own)||!game.players.some(p=>p.id===own)} className={game.revealed&&i===game.correct?"correct-answer":""} onClick={()=>act({kind:"answer",choice:i})}><b>{String.fromCharCode(65+i)}</b>{option}{game.revealed&&i===game.correct?" ✓":""}</button>)}</div>
          <p role="status">{game.revealed?game.finished?"Final scores! "+game.players.filter(p=>game.scores[p.id]===Math.max(...Object.values(game.scores))).map(p=>p.name).join(" & ")+" won.":"Answer revealed.":game.answered.includes(own)?"Answer locked. Waiting for others.":`${game.answered.length} of ${game.players.length} answered`}</p>
        </div>
        {host&&!game.revealed&&<button className="space-button" disabled={!online} onClick={()=>act({kind:"reveal"})}>Reveal answer</button>}
        {host&&game.revealed&&!game.finished&&<button className="space-button solid" disabled={!online} onClick={()=>act({kind:"next"})}>Next question</button>}
        {game.finished&&<Trophy size={24} aria-label="Game finished"/>}
      </>}
      {host&&<div className="together-actions"><button className="space-button" disabled={!ready} onClick={()=>act({kind:"start",game:game.kind})}><RotateCcw size={14}/> Restart game</button><button className="space-button" disabled={!online} onClick={()=>act({kind:"close"})}>End game</button></div>}
    </div>}
  </details>;
}
