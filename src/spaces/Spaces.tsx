import { useRemoteTrack } from "../shared/useRemoteTrack";
import {PrivateRooms} from "./PrivateRooms";
import {clearRecent} from "./cache";
import {validBackup} from "./documents";
import {Meeting,FamilyTime} from "./Gather";
import {RoomAccent} from "./RoomAccent";
import {Wordmark} from "../components/Wordmark";
import {CardShelf} from "./CardShelf";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, PointerEvent } from "react";
import { ArrowDownRight, ArrowLeft, ArrowRight, AudioLines, BookOpen, Check, CircleHelp, Clapperboard, Copy, DoorOpen, Hand, Heart, LayoutGrid, Mic, MicOff, Monitor, Plus, Send, Video, VideoOff, StickyNote, X } from "lucide-react";
import { capacity, modes, roomReactions, type Member, type Mode, type NoteKind, type RoomDocument } from "./protocol";
import { clearCredentials, readLocal, useRoom, writeLocal } from "./useRoom";
import { screenSoundHint } from "../shared/displayMedia";
import { Screen, stamp } from "./Screen";
import { Whiteboard } from "./Whiteboard";
import { RoomPeople } from "./RoomPeople";
import { Avatar, AvatarEditor } from "./Avatar";
import { defaultAvatar } from "./documents";
import { DevicePreview } from "./DevicePreview";
import { RoomCard, type RoomSummary } from "./RoomCard";
import { BackupPanel } from "./BackupPanel";
import "./spaces.css";
import "./rooms.css";
import "./daily.css";
import "./lounge.css";
import {Scene} from "./Scene";
import "./studio.css";
import {TryRoom} from "./TryRoom";
import { Pendant } from "./Pendant";
import {GameNight} from "./GameNight";
import {FamilyCircle} from "./FamilyCircle";
import {MeetingTools} from "./MeetingTools";
import "./together.css";
import {StudyPlan,HostTools} from "./Session";

const activities = {
  study: { title: "Study", detail: "Work through questions together", icon: BookOpen, board: "Study board", description: "Save questions and explanations for your next session." },
  meet: { title: "Meet", detail: "Talk, present, and record decisions", icon: LayoutGrid, board: "Meeting notes", description: "Keep decisions and follow-ups where the team can find them." },
  family: { title: "Family", detail: "Make time for the people you miss", icon: Heart, board: "Room notes", description: "Leave a note or a plan for the next catch-up." },
  watch: { title: "Watch", detail: "Press play on the same screen", icon: Clapperboard, board: "Shared moments", description: "Pin scenes while you watch and jump back to them together." },
};
type SavedRoom = { id: string; name: string; mode: Mode };
const getInvite = () => {const p=new URLSearchParams(location.search),fragment=new URLSearchParams(location.hash.slice(1));return fragment.get("circle")||p.get("circle")||p.get("space")||"";};

function trackPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || !matchMedia("(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)").matches) return;
  const target = event.currentTarget;
  const bounds = target.getBoundingClientRect();
  target.style.setProperty("--pointer-x", ((event.clientX - bounds.left) / bounds.width).toFixed(3));
  target.style.setProperty("--pointer-y", ((event.clientY - bounds.top) / bounds.height).toFixed(3));
}

function resetPointer(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--pointer-x");
  event.currentTarget.style.removeProperty("--pointer-y");
}

function Player({ stream, muted = false, label, audioOnly = false, enableLabel = "Enable room audio" }: {
  stream?: MediaStream; muted?: boolean; label?: string; audioOnly?: boolean; enableLabel?: string;
}) {
  const camera = useRemoteTrack<HTMLVideoElement>(audioOnly ? undefined : stream?.getVideoTracks()[0], true);
  const sound = useRemoteTrack<HTMLAudioElement>(muted ? undefined : stream?.getAudioTracks()[0], false);
  return <>
    {!audioOnly && <video ref={camera.ref} autoPlay muted playsInline aria-label={label}/>}
    {!muted && <audio ref={sound.ref} autoPlay aria-label={audioOnly ? label : undefined}/>}
    {sound.blocked && <button className="space-button resume-audio" onClick={sound.resume}>{enableLabel}</button>}
  </>;
}

function Tile({ member, stream, own, focused, onFocus }: { member: Member; stream?: MediaStream; own: boolean; focused?:boolean; onFocus?:()=>void }) {
  return <div className={`space-tile ${member.hand ? "hand-raised" : ""} ${member.video && stream ? "tile-live" : ""} ${focused?"tile-focused":""}`}>
    <div className="space-avatar" aria-hidden="true">{member.avatar?<Avatar profile={member.avatar}/>:member.name.slice(0,1).toUpperCase()}</div>
    {(member.video || member.audio) && stream && <Player stream={stream} muted={own || !member.audio} audioOnly={!member.video} label={`${member.name} camera`}/>}
    <div className="tile-caption"><span>{member.name}{own && <small> · You</small>}</span>{member.hand ? <Hand size={16} aria-label="Hand raised"/> : member.audio ? <Mic size={15} aria-label="Mic on"/> : <MicOff size={15} aria-label="Mic off"/>}</div>
    {onFocus&&<button className="tile-focus" aria-label={`Focus on ${member.name}`} aria-pressed={!!focused} onClick={onFocus}>{focused?"Unpin":"Focus"}</button>}
  </div>;
}

export default function Spaces() {
  const r = useRoom();
  const [invite, setInvite] = useState(getInvite);
  useEffect(() => {
    // Following a family link from /spaces can change only the URL fragment.
    const syncInvite = () => { if (!r.space && !r.joining) setInvite(getInvite()); };
    window.addEventListener("hashchange", syncInvite);
    return () => window.removeEventListener("hashchange", syncInvite);
  }, [r.space?.id, r.joining]);
  const [name, setName] = useState("");
  const [recoveryKey,setRecoveryKey]=useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<Mode>(()=>modes.find(m=>m===new URLSearchParams(location.search).get("mode"))||"study");
  const [joinURL, setJoinURL] = useState("");
  const [linkError,setLinkError]=useState("");
  const [saved, setSaved] = useState<SavedRoom[]>([]);
  const [panel, setPanel] = useState<"board" | "chat">("board");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<NoteKind>("note");
  const [chat, setChat] = useState("");
  const [copy, setCopy] = useState(false);
  const [focus, setFocus] = useState(false);
  const [showDrawing, setShowDrawing] = useState(true);
  const [checkDevices,setCheckDevices]=useState(false);
  const [summaries,setSummaries]=useState<RoomSummary[]>([]);
  const [pinned,setPinned]=useState("");
  const [screenPointer,setScreenPointer]=useState(false);
  const pointerTime=useRef(0);
  const avatarDialog=useRef<HTMLDialogElement>(null);
  const shareDialog = useRef<HTMLDialogElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const ownStream = useMemo(() => r.local.camera ? new MediaStream([r.local.camera]) : undefined, [r.local.camera]);
  const ownScreen = useMemo(() => r.local.screen ? new MediaStream([r.local.screen]) : undefined, [r.local.screen]);
  const space = r.space;
  const own = space?.members.find(m => m.id === r.id);
  const host = space?.host === r.id;
  const current = activities[space?.mode ?? mode];
  const inviteURL = space ? `${location.origin}/spaces?space=${space.inviteCode}` : "";
  const presenter = space?.members.find(m => m.id === space.presenter);
  const canDraw = space?.mode === "study" || space?.mode === "meet";
  const drawingVisible = canDraw && showDrawing && !presenter;
  useEffect(() => {
    if(!space||!own?.owner)return;
    setSaved(previous=>[{id:space.id,name:space.name,mode:space.mode},...previous.filter(item=>item.id!==space.id)].slice(0,6));
  },[space?.id,space?.mode,space?.name,own?.owner]);
  useEffect(()=>{
    if(space||invite||!saved.length)return;
    let active=true;
    const controller=new AbortController();
    async function refresh() {
      try {
        const response=await fetch("/api/spaces/summary",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({ids:saved.map(room=>room.id),keys:Object.fromEntries(saved.map(room=>[room.id,readLocal("bbtv.owner."+room.id)]))}),signal:controller.signal,cache:"no-store"});
        if(response.ok&&active)setSummaries(await response.json());
      } catch {}
    }
    void refresh();const timer=setInterval(()=>void refresh(),12000);
    return ()=>{active=false;controller.abort();clearInterval(timer);};
  },[saved,!!space,invite]);
  useEffect(() => { if (panel === "chat") chatEnd.current?.parentElement?.scrollTo({ top: chatEnd.current.parentElement.scrollHeight }); }, [space?.chat.length, panel]);
  useEffect(() => { setPanel(space?.mode === "family" ? "chat" : "board"); setShowDrawing(true); }, [space?.mode]);

  function pickInvite(value: string) {
    const text = value.trim();
    if (/^(?:[a-f0-9]{24}|[a-f0-9]{48})$/i.test(text)) return text.toLowerCase();
    try {
      const url = new URL(text, location.origin);
      const candidate = new URLSearchParams(url.hash.slice(1)).get("circle")||url.searchParams.get("circle")||url.searchParams.get("space") || "";
      if (url.origin === location.origin && /^(?:[a-f0-9]{24}|[a-f0-9]{48})$/i.test(candidate)) return candidate.toLowerCase();
    } catch { /* report through the form */ }
    return "";
  }
  function openSaved(id: string) {
    if (name.trim()) r.begin({ type: "join", room: id, name, ownerKey: readLocal("bbtv.owner." + id) });
    else { setInvite(id); document.getElementById("space-name")?.focus(); }
  }
  function restoreCopy(snapshot:RoomDocument) {
    if(!name.trim()){r.setError("Add your name before restoring a room.");document.getElementById("space-name")?.focus();return;}
    r.begin({type:"create",title:snapshot.name,name,mode:snapshot.mode,restore:{format:"bbtv-room",document:snapshot}});
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (invite) {
      r.begin({ type: "join", room: invite, name,ownerKey:recoveryKey.trim()||undefined });
      setRecoveryKey("");
    } else {
      r.begin({ type: "create", title, name, mode });
    }
  }
  async function copyInvite() {
    try { await navigator.clipboard.writeText(inviteURL); setCopy(true); }
    catch { setCopy(false); shareDialog.current?.querySelector("input")?.select(); }
  }
  function leave() {
    shareDialog.current?.close();
    history.replaceState({}, "", "/spaces");
    setTitle("");setInvite("");setRecoveryKey(""); setPanel("board"); setFocus(false); setNote(""); setChat("");
    r.leave();
  }

  const sunset=!invite;
  if (!space) return <div className="spaces-home" data-sunset={sunset} data-mood={mode} data-invite={!!invite}>
    <header className="spaces-nav">
      <a href="/spaces" className="spaces-brand" aria-label="BBTV Spaces home"><Wordmark/></a>
      <a href={invite?"#space-setup":"#space-invite-url"} className="join-shortcut">{invite?"Join":"Join by link"}</a>
      <a href="/classic" className="spaces-classic">Classic watch party <ArrowDownRight size={15}/></a>
    </header>
    <main className="spaces-home-main">
      <section className="spaces-hero" onPointerMove={trackPointer} onPointerLeave={resetPointer}>
        <div className="lounge-window">
        <div className="spaces-hero-photo" aria-hidden="true"><img src="/spaces-lounge.webp" width={1320} height={880} alt="" fetchPriority="high"/></div>
        <Pendant mode={mode}/>
        {!invite && <div className="mood-strip" role="group" aria-label="Lounge lighting and activity">
          {modes.map(key=>{
            const Icon=activities[key].icon;
            return <button type="button" key={key} aria-label={"Choose "+activities[key].title} aria-pressed={mode===key} onClick={()=>setMode(key)}>
              <Icon size={17}/>{activities[key].title}
            </button>;
          })}
        </div>}
        </div>
        <svg className="day-star" aria-hidden="true" viewBox="-60 -60 120 120">
          <g>{Array.from({length:16},(_,i)=><rect key={i} x="-5" y="-57" width="10" height="34" rx="5" transform={`rotate(${i*22.5})`}/>)}</g>
          <circle r="30"/>
          <g fill="#321e15" className="star-face">
            <ellipse cx="-9" cy="-6" rx="3" ry="6"/><ellipse cx="9" cy="-6" rx="3" ry="6"/>
            <path d="M-14 6 Q0 25 14 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/>
          </g>
        </svg>
        <div className="spaces-hero-copy">
          <span className="spaces-overline">{invite ? "BBTV SPACES" : activities[mode].title+" lounge"}</span>
          <h1 key={invite ? "invite" : "home"} aria-label={invite ? "You have a seat." : "A place to show up."}>
            <span className="hero-line"><span>{invite ? "You have" : "A place to"}</span></span>
            <span className="hero-line hero-line-serif"><em>{invite ? "a seat." : "show up."}</em></span>
          </h1>
          <p key={invite||mode} aria-live="polite">{invite ? "Join with your name. Your camera and mic start off." : {
            study:"Pull up a chair. Sketch an idea on the shared board or settle into a quiet study session.",
            meet:"Bring your team together for a call. Sketch a plan and save the decisions in one place.",
            family:"Catch up over video, trade stories and send a little love with your own avatar.",
            watch:"Send a friend one link. Press play together and stay in sync through every pause."
          }[mode]}</p>
          <div className="room-actions"><a href="#space-setup" className="spaces-hero-action">{invite ? "Join the room" : "Open a room"} <ArrowRight size={18}/></a>{sunset&&<TryRoom mode={mode}/>}</div>
        </div>
      </section>
      {!invite&&<div className="link-entry"><strong>Already invited?</strong>        <form onSubmit={event => { event.preventDefault(); setLinkError("");const id = pickInvite(joinURL); if (id) { r.setError(""); setInvite(id); setJoinURL(''); requestAnimationFrame(()=>document.getElementById("space-name")?.focus()); } else setLinkError("Enter a room ID or a BBTV invite link."); }}>
          <label htmlFor="space-invite-url">Room ID or invite link</label>
          <div><input id="space-invite-url" value={joinURL} onChange={event => setJoinURL(event.target.value)} required placeholder="Paste a link or enter a room ID"/><button className="space-button" aria-label="Use invite"><ArrowRight size={18}/></button></div>
        </form>{linkError&&<p role="alert">{linkError}</p>}</div>}
      {!invite&&<div className="private-entry"><PrivateRooms restore={(doc,display)=>{
        setName(display);
        r.begin({type:"create",title:doc.name,name:display,mode:doc.mode,restore:{format:"bbtv-room",document:doc}});
      }}/></div>}
      <section className="spaces-booking" id="space-setup" tabIndex={-1}>
        <div className="spaces-activities">
          <h2>{invite ? "You have a seat." : "What brings you together?"}</h2>
          {invite ? <p>Your host chose the activity. Enter your name to join with your camera and mic off. Everyone in the room can see the shared content.</p> : <div className="activity-grid" role="group" aria-label="Room activity">
            {modes.map(key => { const activity = activities[key]; const Icon = activity.icon; return <button key={key} aria-pressed={mode === key} onPointerMove={trackPointer} onPointerLeave={resetPointer} onClick={() => setMode(key)}>
              <span className="activity-icon"><Icon size={19}/></span><span><strong>{activity.title}</strong><small>{activity.detail}</small></span>
            </button>; })}
          </div>}
        </div>
        <form className="space-entry" onSubmit={submit}>
          <label htmlFor="space-name">Your name</label><input autoFocus={!!invite} id="space-name" required value={name} onChange={event => setName(event.target.value)} maxLength={32} placeholder="e.g. Alex" autoComplete="off"/>
          {invite&&<details><summary>Reclaim ownership (optional)</summary><label>Owner recovery key<input type="password" autoComplete="off" maxLength={48} pattern="[a-f0-9]{48}" value={recoveryKey} onChange={e=>setRecoveryKey(e.target.value)} placeholder="Private owner key"/></label><small>Only use this if you created the room and saved its private key.</small></details>}
          {!invite && <><label htmlFor="space-title">Room name</label><input id="space-title" required value={title} onChange={event => setTitle(event.target.value)} maxLength={64} placeholder="e.g. Friday study group"/></>}
          <button type="button" className="space-button device-check-action" onClick={()=>setCheckDevices(true)}><Video size={15}/> Check camera & microphone</button>
          <button className="space-button solid" disabled={r.joining || !name.trim() || (!invite && !title.trim())}>{r.joining ? "Opening…" : invite ? "Join room" : "Create room"}<ArrowRight size={17}/></button>
          <a className="policy-link" target="_blank" rel="noopener noreferrer" href="/privacy.html">Privacy and sharing rules</a>
          {!invite&&<details><summary>Open a downloaded backup</summary>
            <p>Enter your name first. This creates a separate room with a new invite.</p>
            <input aria-label="Open backup" type="file" accept=".json" onChange={async event=>{
              const file=event.currentTarget.files?.[0];event.currentTarget.value="";
              if(!file)return;
              try{
                if(file.size>1400000)throw new Error();
                const doc=JSON.parse(await file.text());
                if(!validBackup(doc))throw new Error();
                restoreCopy(doc.document);
              }catch{r.setError("Choose a valid BBTV room backup.")}
            }}/>
          </details>}
          {r.error && <p role="alert" className="space-error">{r.error}</p>}
          {invite && <button type="button" className="space-text-button" onClick={() => { setInvite(""); r.leave(); history.replaceState({}, "", "/spaces"); }}>Create your own room instead</button>}
        </form>
      </section>
      {!invite&&saved.length>0&&<div className="spaces-return">
        {!invite&&<div><h2>Rooms you hosted this visit</h2><p>This list clears on refresh. Save a backup to keep a copy.</p><button className="space-text-button" onClick={()=>{clearRecent();clearCredentials();setSaved([]);setSummaries([]);setName("")}}>Clear this list</button>{saved.length > 0 && <ul className="recent-rooms">{saved.map(room => <RoomCard key={room.id} room={room} summary={summaries.find(summary=>summary.id===room.id)} disabled={r.joining} onOpen={openSaved} onRestore={restoreCopy}/>)}</ul>}</div>}

      </div>}
    </main>
    {checkDevices&&<DevicePreview onClose={()=>setCheckDevices(false)}/>}
  </div>;

  return <div className={`spaces-live activity-${space.mode}${focus ? " focus-stage" : ""}`}>
    <header className="room-nav">
      <button className="space-icon" onClick={leave} aria-label="Back to rooms"><ArrowLeft size={20}/></button>
      <div><strong>{space.name}</strong><span><i className={r.online ? "online" : ""}/>{r.online ? `${space.members.length} of ${capacity} seats` : "Reconnecting…"}</span></div>
      <span className="room-mode-label">{space.mode === "study" ? <BookOpen size={14}/> : space.mode === "family" ? <Heart size={14}/> : space.mode === "meet" ? <LayoutGrid size={14}/> : <Clapperboard size={14}/>} {current.title}</span>
      {space.recording?.phase==="recording"&&<span className="recording-banner" role="status">● REC</span>}
      <button className="space-button invite-action" onClick={() => { setCopy(false); shareDialog.current?.showModal(); }}><Copy size={15}/> Invite</button>
      {!r.online&&<button className="space-button solid reconnect-action" onClick={r.reconnect}>Reconnect</button>}
    </header>
    <main className="room-workspace">
      <div className="room-main">
        <div className="stage-heading" onPointerMove={trackPointer} onPointerLeave={resetPointer}>
          <Scene key={space.mode} mode={space.mode}/>
          <div><span className="spaces-overline">{space.mode === "study" ? "STUDY   /   01" : space.mode === "meet" ? "MEET   /   02" : space.mode === "family" ? "FAMILY   /   03" : "WATCH   /   04"}</span>
            <h1 key={presenter ? "presentation" : space.mode}>{presenter ? "Presentation" : space.mode === "family" ? "Family lounge" : space.mode === "meet" ? "Meeting room" : current.title}</h1></div>
          <label className="activity-picker"><span>Activity</span>
            <select aria-label="Room activity" value={space.mode} disabled={!host || !r.online} onChange={event => r.send({ type: "mode", mode: event.target.value as Mode })}>
              {modes.map(key => <option key={key} value={key}>{activities[key].title}</option>)}
            </select>
          </label>
        </div>
        <div className="room-tools">
        {canDraw && !presenter && <div className="whiteboard-switch" role="group" aria-label="Room stage">
          <button aria-pressed={showDrawing} onClick={() => setShowDrawing(true)}>Whiteboard</button>
          <button aria-pressed={!showDrawing} onClick={() => setShowDrawing(false)}>{space.mode === "meet" ? "Discussion" : "Cameras"}</button>
        </div>}
        {space.mode!=="meet"&&<RoomAccent key={"accent:"+space.id+":"+space.mode} mode={space.mode} online={r.online} sendChat={text=>r.send({type:"chat",text})}/>}
        </div>
        {space.mode==="meet"&&<Meeting space={space} send={r.send} host={host} online={r.online} offset={r.offset} file={r.file}/>}
        {space.mode==="meet"&&<MeetingTools key={space.id} space={space} id={r.id} host={host} online={r.online} local={r.local} remote={r.remote} send={r.send}/>}
        {space.mode==="family"&&<FamilyTime invite={space.inviteCode||""}/>}
        {(space.mode==="family"||space.mode==="watch")&&<><FamilyCircle key={space.id} space={space} owner={!!own?.owner} host={host} online={r.online} offset={r.offset} persistent={r.persistent} pass={r.circlePass} ownerKey={own?.owner?readLocal("bbtv.owner."+space.id):""} send={r.send}/><GameNight space={space} own={own?.writer||""} host={host} online={r.online} send={r.send}/></>}
        <CardShelf key={space.id+space.mode} space={space} send={r.send} host={host} online={r.online} offset={r.offset}/>
        <div className="media-stage">
          {drawingVisible && <Whiteboard drawing={space.drawing} ink={space.ink} writer={own?.writer || r.id} host={host} online={r.online} error={r.error} send={r.send}
            pages={space.pages} page={space.page} redo={space.redo.includes(own?.writer || r.id)} saving={r.saving} pointers={r.pointers} notes={space.notes}/>}
          {presenter && <div className="room-presentation" onPointerMove={event=>{
            if(!screenPointer||!r.online||(!host&&presenter.id!==r.id)||Date.now()-pointerTime.current<65)return;
            pointerTime.current=Date.now();const bounds=event.currentTarget.getBoundingClientRect();
            r.send({type:"pointer",surface:"screen",page:space.page,x:Math.max(0,Math.min(1600,(event.clientX-bounds.left)/bounds.width*1600)),y:Math.max(0,Math.min(1000,(event.clientY-bounds.top)/bounds.height*1000))});
          }}>
            {presenter.id!==r.id && !r.remote[presenter.id]?.screen.getVideoTracks().length && <p role="status">Connecting to {presenter.name}’s screen…</p>}
            <Player stream={presenter.id === r.id ? ownScreen : r.remote[presenter.id]?.screen} muted label={`Screen shared by ${presenter.name}`}/>
            {presenter.id !== r.id && presenter.screenAudio && <Player stream={r.remote[presenter.id]?.screen} audioOnly label="Shared screen audio" enableLabel="Enable shared sound"/>}
            <span>{presenter.name} is sharing · {presenter.screenAudio ? "Sound on" : "Video only"}</span>
            <svg className="presentation-pointers" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true">
              {r.pointers.filter(pointer=>pointer.surface==="screen").map(pointer=><g key={pointer.id} transform={`translate(${pointer.x} ${pointer.y})`}><circle r="13" fill="#efb267"/><text x="20" y="-12" fill="#fff3dd" fontSize="24">{pointer.name}</text></g>)}
            </svg>
          </div>}
          {presenter?.id === r.id && !presenter?.screenAudio && <p className="space-pilot-note">{screenSoundHint}</p>}
          {presenter&&<div className="presentation-tools">
            <button className="space-button" aria-pressed={focus} onClick={()=>setFocus(!focus)}>Focus presentation</button>
            {(host||presenter.id===r.id)&&<button className="space-button" aria-label="Shared presentation pointer" aria-pressed={screenPointer} onClick={()=>setScreenPointer(!screenPointer)}>Shared pointer</button>}
          </div>}
          {!presenter && space.mode === "watch" && <Screen watch={space.watch} id={r.id} host={space.host} count={space.members.length} offset={r.offset} online={r.online} act={action => r.send({ type: "watch", action })}/>}
          <div className={`space-seats ${presenter || space.mode === "watch" || drawingVisible ? "seat-strip" : ""}`} aria-label="People in the room">
            {space.members.map(member => <Tile key={member.id} member={member} own={member.id === r.id} stream={member.id === r.id ? ownStream : r.remote[member.id]?.call}
              focused={pinned===member.id} onFocus={space.mode==="meet"?()=>setPinned(pinned===member.id?"":member.id):undefined}/>)}
            {space.members.length < capacity && !(presenter || space.mode === "watch" || drawingVisible) && <button className="space-tile empty-seat" onClick={() => { setCopy(false); shareDialog.current?.showModal(); }}><Plus size={23}/> Invite to an open seat</button>}
          </div>
          {space.mode === "family" && <div className="family-reaction-stream" aria-live="polite">
            {r.reactions.map(reaction => <div className="family-reaction" key={reaction.id}>{reaction.avatar?<Avatar profile={reaction.avatar}/>:<span aria-hidden="true">{reaction.emoji}</span>}<small>{reaction.name} sent {reaction.avatar?"an avatar reaction":reaction.emoji}</small></div>)}
          </div>}
        </div>
        {space.mode === "family" && <div className="family-social">
          <div className="family-reactions" role="group" aria-label="Family reactions">
            {roomReactions.map(emoji => <button key={emoji} aria-label={`Send ${emoji} reaction`} disabled={!r.online} onClick={() => r.send({type:"reaction",emoji})}>{emoji}</button>)}
          </div>
          <div className="personal-reactions" role="group" aria-label="Personal avatar reactions">
            {(["smile","laugh","wow"] as const).map(expression=><button key={expression} aria-label={"Send my "+expression} disabled={!r.online} onClick={()=>r.send({type:"reaction",expression})}><Avatar profile={{...(own?.avatar||defaultAvatar),expression}}/></button>)}
            <button className="space-text-button" onClick={()=>avatarDialog.current?.showModal()}>My avatar</button>
          </div>
          {host && <button className="space-button" disabled={!r.online} onClick={() => r.send({type:"mode",mode:"watch"})}><Clapperboard size={16}/> Movie night</button>}
        </div>}
        <nav className="space-dock" aria-label="Call controls">
          <button className="space-button" aria-pressed={!!r.local.audio} disabled={!r.online && !r.local.audio} onClick={() => void r.toggle("audio")}>{r.local.audio ? <Mic size={17}/> : <MicOff size={17}/>}<span>Mic</span></button>
          <button className="space-button" aria-pressed={!!r.local.camera} disabled={!r.online && !r.local.camera} onClick={() => void r.toggle("camera")}>{r.local.camera ? <Video size={17}/> : <VideoOff size={17}/>}<span>Camera</span></button>
          <button className="space-button" data-share="screen" aria-pressed={!!r.local.screen} disabled={!r.online || (!!presenter && presenter.id !== r.id)} onClick={() => void r.toggle("screen")}><Monitor size={17}/><span>{r.local.screen?"Stop sharing":presenter?"Sharing in use":"Share"}</span></button>
          <button className="space-button" aria-pressed={!!own?.hand} disabled={!r.online} onClick={() => r.send({ type: "hand", value: !own?.hand })}><Hand size={17}/><span>Hand</span></button>
          <button className="space-button focus-toggle" aria-pressed={focus} onClick={() => setFocus(!focus)}><LayoutGrid size={17}/><span>{focus ? "Show panel" : "Focus"}</span></button>
          <button className="space-button leave-room" onClick={leave}><DoorOpen size={17}/><span>Leave</span></button>
        </nav>
        {r.online&&<button className="space-text-button repair-call" onClick={r.reconnect}>Reconnect call</button>}
        {r.error && <div className="space-error room-error" role="alert">{r.error}<button className="space-icon" aria-label="Dismiss notice" onClick={() => r.setError("")}><X size={17}/></button></div>}
      </div>
      <aside className="space-board">
        <div className="board-tabs" role="group" aria-label="Room tools">
          <button aria-pressed={panel === "board"} onClick={() => setPanel("board")}><StickyNote size={16}/> {canDraw ? "People" : "Notes"}</button>
          <button aria-pressed={panel === "chat"} onClick={() => setPanel("chat")}><AudioLines size={17}/> Chat</button>
        </div>
        {panel==="board" && space.mode==="study" && <StudyPlan key={space.id} space={space} host={host} online={r.online} send={r.send} offset={r.offset}/>}
        {panel === "board" && canDraw ? <RoomPeople space={space} id={r.id} online={r.online} send={r.send}/> : panel === "board" ? <>
          <div className="board-title" key={space.mode}><h2>{current.board}</h2><p>{current.description}</p></div>
          <form className="note-form" onSubmit={event => { event.preventDefault(); if (note.trim() && r.send({ type: "note", text: note, kind, pin: space.mode === "watch" && !!space.watch.url })) setNote(""); }}>
            <label className="sr-only" htmlFor="board-note">Write to the room board</label>
            <textarea id="board-note" maxLength={500} required value={note} onChange={event => setNote(event.target.value)} placeholder={space.mode === "watch" ? "Name a scene or leave a note…" : "What should the group remember?"}/>
            <div><select aria-label="Note type" value={kind} onChange={event => setKind(event.target.value as NoteKind)}><option value="note">Note</option><option value="question">Question</option><option value="decision">Decision</option></select>
              <button className="space-button solid" disabled={!r.online || !note.trim()}><Plus size={16}/> {space.mode === "watch" && space.watch.url ? "Pin moment" : "Save to room"}</button></div>
          </form>
          <ol className="board-items">
            {space.notes.length === 0 && <li className="board-empty"><CircleHelp size={18}/><span>Notes stay here when everyone leaves.</span></li>}
            {[...space.notes].reverse().map(item => <li key={item.id} data-done={item.done}>
              <div className="board-item-meta"><span>{item.kind} · {item.author}</span>{item.done && <Check size={15} aria-label="Resolved"/>}</div>
              <p>{item.text}</p>
              <div className="board-item-actions">
                {item.position !== undefined && item.source === space.watch.url && space.mode === "watch" && <button className="space-text-button" disabled={!r.online || !!presenter || (!host && !space.watch.allowControl)} onClick={() => r.send({ type: "watch", action: { kind: "seek", position: item.position! } })}>Jump to {stamp(item.position)}</button>}
                {host && item.kind === "question" && <button className="space-text-button" disabled={!r.online} onClick={() => r.send({ type: "resolve", id: item.id })}>{item.done ? "Reopen" : "Mark resolved"}</button>}
              </div>
            </li>)}
          </ol>
        </> : <>
          <div className="board-title"><h2>{space.mode === "family" ? "Family chat" : "Conversation"}</h2><p>Chat stays with this live session.</p></div>
          <div className="space-chat-list" aria-label="Room messages">{space.chat.map(message => <div key={message.id}><strong>{message.name}</strong><p>{message.text}</p></div>)}<div ref={chatEnd}/></div>
          <form className="space-chat-form" onSubmit={event => { event.preventDefault(); if (chat.trim() && r.send({type:"chat",text:chat})) setChat(""); }}>
            <input aria-label="Message the room" placeholder="Message the room" maxLength={600} required value={chat} onChange={event => setChat(event.target.value)}/>
            <button className="space-icon" aria-label="Send message" disabled={!r.online || !chat.trim()}><Send size={18}/></button>
          </form>
        </>}
        {host&&<HostTools space={space} online={r.online} send={r.send} owner={!!own?.owner}/>}
        <a className="policy-link" href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy and sharing rules</a>
        {own?.owner&&<BackupPanel space={space} host={host} online={r.online} persistent={r.persistent} deviceBackup={r.deviceBackup} history={r.history} send={r.send}/>}
      </aside>
    </main>
    <dialog ref={shareDialog} className="space-invite" aria-labelledby="space-invite-heading">
      <button className="space-icon invite-close" aria-label="Close invite" onClick={() => shareDialog.current?.close()}><X size={19}/></button>
      <span className="spaces-overline">ROOM INVITATION</span><h2 id="space-invite-heading">Pull up a seat.</h2>
      <p>Anyone with this link can see the shared board, notes and cards in this room. It expires when everyone leaves. Create a new room for a new group.</p>{!r.persistent && <p className="space-pilot-note">Pilot rooms may reset when the site restarts.</p>}
      <p>Room ID <code>{space.inviteCode}</code></p>
      <label>Room invite link<input readOnly value={inviteURL} onFocus={event => event.target.select()}/></label>
      <button className="space-button solid" onClick={() => void copyInvite()}>{copy ? <Check size={17}/> : <Copy size={17}/>} {copy ? "Copied" : "Copy invite link"}</button>
    </dialog>
    <dialog ref={avatarDialog} className="space-invite avatar-dialog" aria-labelledby="avatar-title">
      <button className="space-icon invite-close" aria-label="Close avatar editor" onClick={()=>avatarDialog.current?.close()}><X size={18}/></button>
      <h2 id="avatar-title">Make it yours.</h2>
      <AvatarEditor key={JSON.stringify(own?.avatar)} profile={own?.avatar} onSave={avatar=>{
        writeLocal("bbtv.avatar",JSON.stringify(avatar));r.send({type:"profile",avatar});avatarDialog.current?.close();
      }}/>
    </dialog>
  </div>;
}
