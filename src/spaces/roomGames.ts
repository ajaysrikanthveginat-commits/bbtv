// Server-authoritative, live-only games. All artwork/UI is original BBTV code.
export type GameKind="three-in-a-row"|"trivia";
export type GamePlayer={id:string;name:string};
export type GameAction={kind:"start";game:GameKind}|{kind:"close"}|{kind:"move";cell:number}|{kind:"answer";choice:number}|{kind:"reveal"}|{kind:"next"};
type BoardGame={kind:"three-in-a-row";players:GamePlayer[];board:("X"|"O"|null)[];turn:0|1;winner:0|1|"draw"|null};
type QuizGame={kind:"trivia";players:GamePlayer[];round:number;order:number[];answers:Record<string,number>;scores:Record<string,number>;revealed:boolean;finished:boolean};
export type RoomGame=BoardGame|QuizGame;
export type GameView=BoardGame|{kind:"trivia";players:GamePlayer[];round:number;total:number;question:string;options:string[];answered:string[];scores:Record<string,number>;correct?:number;answers?:Record<string,number>;revealed:boolean;finished:boolean};

const questions=[
  {question:"Which planet has the shortest year?",options:["Mars","Mercury","Earth","Venus"],correct:1},
  {question:"What is the largest ocean on Earth?",options:["Atlantic","Indian","Arctic","Pacific"],correct:3},
  {question:"Which fruit has its seeds on the outside?",options:["Strawberry","Mango","Apple","Grape"],correct:0},
  {question:"How many sides does a hexagon have?",options:["Five","Seven","Six","Eight"],correct:2},
  {question:"What do bees collect from flowers to make honey?",options:["Roots","Nectar","Leaves","Seeds"],correct:1},
  {question:"Which animal is the tallest on land?",options:["Elephant","Ostrich","Giraffe","Camel"],correct:2},
  {question:"Which musical instrument has black and white keys?",options:["Flute","Guitar","Drum","Piano"],correct:3},
  {question:"What is the name of the galaxy containing Earth?",options:["Milky Way","Andromeda","Whirlpool","Sombrero"],correct:0},
  {question:"Which natural material is famously produced by silkworms?",options:["Wool","Cotton","Silk","Linen"],correct:2},
  {question:"How many minutes are in two hours?",options:["100","120","90","150"],correct:1},
];
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const hostOnly=(host:boolean)=>{if(!host)throw new Error("Only the room host can do that.");};
function result(board:BoardGame["board"]):BoardGame["winner"]{
  for(const [a,b,c] of lines)if(board[a]&&board[a]===board[b]&&board[a]===board[c])return board[a]==="X"?0:1;
  return board.every(Boolean)?"draw":null;
}
function reveal(game:QuizGame):QuizGame{
  if(game.revealed)return game;
  const answer=questions[game.order[game.round]].correct;
  const scores={...game.scores};
  for(const p of game.players)if(game.answers[p.id]===answer)scores[p.id]++;
  return {...game,scores,revealed:true,finished:game.round===game.order.length-1};
}
export function gameView(game:RoomGame|undefined):GameView|undefined {
  if(!game)return undefined;
  if(game.kind==="three-in-a-row")return game;
  const q=questions[game.order[game.round]];
  return {kind:game.kind,players:game.players,round:game.round+1,total:game.order.length,question:q.question,options:q.options,answered:Object.keys(game.answers),scores:game.scores,revealed:game.revealed,finished:game.finished,...(game.revealed?{correct:q.correct,answers:game.answers}:{})};
}
export function updateGame(game:RoomGame|undefined,action:GameAction,actor:string,isHost:boolean,active:GamePlayer[],random=Math.random):RoomGame|undefined{
  if(!action||typeof action!=="object"||!active.some(p=>p.id===actor))throw new Error("Join the room to play.");
  if(action.kind==="close"){hostOnly(isHost);return undefined;}
  if(action.kind==="start"){
    hostOnly(isHost);
    if(active.length<2)throw new Error("Invite at least one more person to play.");
    if(action.game==="three-in-a-row"){
      const players=[active.find(p=>p.id===actor)!,active.find(p=>p.id!==actor)!];
      return {kind:action.game,players,board:Array(9).fill(null),turn:0,winner:null};
    }
    if(action.game!=="trivia")throw new Error("Choose a game.");
    const order=questions.map((_,i)=>i);
    for(let i=order.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[order[i],order[j]]=[order[j],order[i]];}
    return {kind:action.game,players:[...active],round:0,order:order.slice(0,5),answers:{},scores:Object.fromEntries(active.map(p=>[p.id,0])),revealed:false,finished:false};
  }
  if(!game)throw new Error("Start a game first.");
  if(game.kind==="three-in-a-row"){
    if(action.kind!=="move"||game.winner!==null||!game.players.every(p=>active.some(a=>a.id===p.id))||game.players[game.turn].id!==actor||!Number.isInteger(action.cell)||action.cell<0||action.cell>8||game.board[action.cell]!==null)throw new Error("That move isn't available.");
    const board=[...game.board];board[action.cell]=game.turn===0?"X":"O";
    return {...game,board,turn:game.turn===0?1:0,winner:result(board)};
  }
  if(action.kind==="answer"){
    if(game.revealed||!game.players.some(p=>p.id===actor)||Object.hasOwn(game.answers,actor)||!Number.isInteger(action.choice)||action.choice<0||action.choice>3)throw new Error("You can't answer this question again.");
    const next={...game,answers:{...game.answers,[actor]:action.choice}};
    return game.players.every(p=>Object.hasOwn(next.answers,p.id))?reveal(next):next;
  }
  if(action.kind==="reveal"){hostOnly(isHost);return reveal(game);}
  if(action.kind==="next"){
    hostOnly(isHost);
    if(!game.revealed||game.finished)throw new Error("Reveal the current answer first.");
    return {...game,round:game.round+1,answers:{},revealed:false};
  }
  throw new Error("That game action isn't available.");
}
