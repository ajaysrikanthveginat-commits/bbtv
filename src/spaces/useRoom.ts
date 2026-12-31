import { useCallback, useEffect, useRef, useState } from "react";
import { captureDisplay } from "../shared/displayMedia";
import { RoomMedia, type MediaSlot } from "./mesh";
import type { AvatarProfile, RoomEvent, RoomPointer, RoomRequest, Space } from "./protocol";
import { cacheRoom } from "./cache";
import { validAvatar } from "./documents";
import { forgetOwnerRecovery, ownerRecovery, rememberOwnerRecovery } from "./ownerRecovery";

type Entry = Extract<RoomRequest, { type: "create" | "join" }>;
type Slot = "camera" | "audio" | "screen";
type Incoming = { call: MediaStream; screen: MediaStream };
const credentials=new Map<string,string>();
function clearActiveOwner(){try{forgetOwnerRecovery(sessionStorage)}catch{/* storage disabled */}}
export function clearCredentials(){credentials.clear();clearActiveOwner()}
export function readLocal(key: string): string {
  if(key.startsWith("bbtv.owner."))return credentials.get(key)||"";
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}
export function writeLocal(key: string, value: string) {
  if(key.startsWith("bbtv.owner.")){credentials.set(key,value);return}
  try { localStorage.setItem(key, value); } catch { /* browser storage is optional */ }
}

function compactVideo(group = false) {
  const net = (navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  return group || window.matchMedia("(max-width: 760px), (pointer: coarse)").matches ||
    net?.saveData || ["slow-2g","2g","3g"].includes(net?.effectiveType || "");
}

function cameraSize(group: boolean) {
  return compactVideo(group)
    ? {width:{ideal:320},height:{ideal:240},frameRate:{ideal:15,max:15}}
    : {width:{ideal:640,max:960},height:{ideal:480},frameRate:{max:24}};
}

export function useRoom() {
  const [circlePass,setCirclePass]=useState("");
  const [file,setFile]=useState<{filename:string;data:string;author:string}|null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [space, setSpace] = useState<Space | null>(null);
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  const [persistent, setPersistent] = useState(false);
  const [offset, setOffset] = useState(0);
  const [remote, setRemote] = useState<Record<string, Incoming>>({});
  const [reactions, setReactions] = useState<{ id: string; emoji: string; name: string; avatar?:AvatarProfile; at: number }[]>([]);
  const [pointers,setPointers]=useState<(RoomPointer & {at:number})[]>([]);
  const [versionHistory,setHistory]=useState<{version:number;at:number}[]>([]);
  const [saving,setSaving]=useState(false);
  const [deviceBackup,setDeviceBackup]=useState(false);
  const [local, setLocal] = useState<Partial<Record<MediaSlot, MediaStreamTrack>>>({});
  const group = (space?.members.length ?? 0) >= 3;
  // Three outgoing encoders can saturate a phone. Also adapt cameras already on when guests join.
  useEffect(() => {
    const camera = local.camera;
    if (!camera || camera.readyState !== "live") return;
    const resize = () => {
      const {deviceId, width} = camera.getConstraints();
      const target = cameraSize(group);
      if (typeof width === "object" && width.ideal === target.width.ideal) return;
      void camera.applyConstraints({...target, deviceId}).catch(() => {
        // Keep the current working capture mode on fixed-format devices.
      });
    };
    resize();
    const network = (navigator as Navigator & {connection?:EventTarget}).connection;
    network?.addEventListener("change", resize);
    return () => network?.removeEventListener("change", resize);
  }, [group, local.camera]);
  const socket = useRef<WebSocket | null>(null);
  const pendingInk=useRef(new Set<string>());
  const lastEntry=useRef<Entry|null>(null);
  const boardRevision=useRef<number|undefined>(undefined);
  const media = useRef<RoomMedia | null>(null);
  const devices = useRef<Partial<Record<MediaSlot, MediaStreamTrack>>>({});
  const busy = useRef(new Set<Slot>());
  const present = useRef(false);
  const fail = useCallback((message: string) => setError(message), []);
  const send = useCallback((action: RoomRequest) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    if(action.type==="draw"&&action.phase==="start"){pendingInk.current.add(action.stroke);setSaving(true);}
    if(action.type==="profile"&&lastEntry.current)lastEntry.current={...lastEntry.current,avatar:action.avatar};
    if(action.type==="history")setHistory([]);
    socket.current.send(JSON.stringify(action));
    return true;
  }, []);

  const setTrack = useCallback((slot: MediaSlot, track?: MediaStreamTrack) => {
    devices.current[slot]?.stop();
    devices.current = { ...devices.current, [slot]: track };
    void media.current?.setTrack(slot, track);
    setLocal(devices.current);
  }, []);
  const clearPresentation = useCallback(() => {
    present.current = false;
    setTrack("screenAudio");
    setTrack("screen");
  }, [setTrack]);
  const stopTracks = useCallback(() => {
    for (const track of Object.values(devices.current)) track?.stop();
    devices.current = {};
    present.current = false;
    setLocal({});
  }, []);
  function begin(action: Entry) {
    setError("");
    setCirclePass("");
    if(action.type==="join"&&!action.ownerKey){
      try {
        const recovery=ownerRecovery(sessionStorage,action.room);
        if(recovery)action={...action,room:recovery.room,ownerKey:recovery.ownerKey,resumeKey:recovery.resumeKey};
      } catch { /* preserve guest entry if session storage is disabled */ }
      if(!action.ownerKey){const key=readLocal("bbtv.owner."+action.room);if(key)action={...action,ownerKey:key};}
    }
    let avatar:AvatarProfile|undefined;
    try { const value=JSON.parse(readLocal("bbtv.avatar"));if(validAvatar(value))avatar=value; } catch {}
    const request={...action,avatar:action.avatar||avatar};
    lastEntry.current=request;setEntry(request);
  }
  function reconnect() {
    if(!lastEntry.current)return;
    setError("");setEntry({...lastEntry.current});
  }
  useEffect(()=>{
    if(!space||!space.members.some(m=>m.id===id&&m.owner))return;
    let active=true;
    void cacheRoom(space).then(()=>{if(active)setDeviceBackup(true);}).catch(()=>{if(active)setDeviceBackup(false);});
    return ()=>{active=false;};
  },[space?.id,space?.version]);
  useEffect(()=>{
    if(!pointers.length)return;
    const timer=setTimeout(()=>setPointers(current=>current.filter(item=>Date.now()-item.at<1700)),1800);
    return ()=>clearTimeout(timer);
  },[pointers]);

  useEffect(() => {
    if (!reactions.length) return;
    const timer = setTimeout(() => setReactions(current => current.filter(item => Date.now() - item.at < 3200)), 3400);
    return () => clearTimeout(timer);
  }, [reactions]);

  useEffect(() => {
    setFile(null);
    if (!entry) return;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let releaseDevices: ReturnType<typeof setTimeout> | undefined;
    let paused: {room:string; key:string} | undefined;
    function release() {
      clearTimeout(releaseDevices);
      paused = undefined;
      stopTracks();
    }
    let attempts = 0;
    let requested = entry;
    let initialError = false;
    let joined = false;
    let lastRoom = "";
    function connect() {
      joined = false;
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/spaces-ws`);
      socket.current = ws;
      ws.onopen = () => {
        send(requested);
        send({ type: "clock", at: Date.now() });
        timer = setInterval(() => send({ type: "clock", at: Date.now() }), 5000);
      };
      ws.onmessage = event => {
        if (!active || ws !== socket.current) return;
        const message = JSON.parse(event.data) as RoomEvent;
        switch (message.type) {
          case "joined": {
            attempts = 0;
            joined = true;
            lastRoom = message.room;
            const ownerKey=message.owner ? (message.ownerKey || (requested.type==="join"?requested.ownerKey:undefined) || readLocal("bbtv.owner."+message.room)) : undefined;
            if(ownerKey){
              writeLocal("bbtv.owner."+message.room,ownerKey);
              try{rememberOwnerRecovery(sessionStorage,{room:message.room,invite:message.inviteCode,ownerKey,resumeKey:message.resumeKey})}catch{/* optional tab recovery */}
            }else clearActiveOwner();
            const familyKey=requested.type==="join"&&/^[a-f0-9]{48}$/.test(requested.room)?requested.room:"";
            requested = { type: "join", room: message.owner?message.room:familyKey||message.inviteCode, name: requested.name, ownerKey,resumeKey:message.resumeKey };
            requested.avatar = lastEntry.current?.avatar;
            lastEntry.current=requested;

            history.replaceState({}, "", familyKey&&!message.owner?"/spaces#circle="+familyKey:"/spaces?space=" + message.inviteCode);
            setId(message.id);
            setError("");
            media.current = typeof RTCPeerConnection === "undefined" ? null : new RoomMedia(
              message.id, message.iceServers, (to, signal) => send({ type: "rtc", to, signal }),
              (peer, stream) => setRemote(current => {
                const next = { ...current };
                if (stream) next[peer] = stream;
                else delete next[peer];
                return next;
              }), fail, message.iceTransportPolicy,
            );
            if (paused) {
              if (paused.room !== message.room || paused.key !== message.resumeKey) release();
              else {
                clearTimeout(releaseDevices);
                paused = undefined;
                for (const slot of ["camera", "audio"] as const) {
                  const track = devices.current[slot];
                  if (!track) continue;
                  if (track.readyState !== "live") { setTrack(slot); continue; }
                  track.enabled = true;
                  void media.current?.setTrack(slot, track);
                }
                send({type:"devices", audio:!!devices.current.audio, video:!!devices.current.camera});
              }
            }
            setPersistent(message.persistent);
            setOnline(true);
            break;
          }
          case "circle-pass":setCirclePass(message.pass);break;
          case "handout":setFile(message);break;
          case "state":
            if(message.space.mode!=="meet")setFile(null);
            if(boardRevision.current!==undefined&&boardRevision.current!==message.space.drawing.revision){pendingInk.current.clear();setSaving(false);}
            boardRevision.current=message.space.drawing.revision;
            setSpace(message.space);
            media.current?.sync(message.space.members);
            break;
          case "ink":
            if(message.finished){pendingInk.current.delete(message.stroke.id);setSaving(pendingInk.current.size>0);}
            setSpace(current => {
              if (!current || message.revision !== current.drawing.revision) return current;
              const stroke = message.stroke;
              if (message.finished) return {
                ...current,
                drawing: { ...current.drawing, strokes: [...current.drawing.strokes.filter(item => item.id !== stroke.id), stroke] },
                pages:current.pages.map(page=>page.id===current.page?{...page,strokes:[...current.drawing.strokes.filter(item=>item.id!==stroke.id),stroke]}:page),
                version:message.version,updatedAt:message.updatedAt,redo:current.redo.filter(id=>id!==stroke.author),
                ink: current.ink.filter(item => item.id !== stroke.id),
              };
              const previous = current.ink.find(item => item.id === stroke.id);
              return { ...current, ink: [
                ...current.ink.filter(item => item.id !== stroke.id),
                { ...stroke, points: [...(previous?.points || []), ...stroke.points] },
              ] };
            });
            break;
          case "rtc": media.current?.receive(message.from, message.signal); break;
          case "pointer":setPointers(current=>[...current.filter(item=>item.id!==message.pointer.id),{...message.pointer,at:Date.now()}]);break;
          case "history":setHistory(message.versions);break;
          case "reaction":
            setReactions(current => [...current.slice(-5), { ...message, at: Date.now() }]);
            break;
          case "clock": setOffset(message.now - (message.at + Date.now()) / 2); break;
          case "error":
            setError(message.message);
            if(message.action==="join"&&requested.type==="join"&&requested.ownerKey&&/owner credential is invalid|invite is invalid or has ended/.test(message.message)){
              clearActiveOwner();
              credentials.delete("bbtv.owner."+requested.room);
            }
            if(message.action==="draw"){pendingInk.current.clear();setSaving(false);}
            if (!joined && (message.action === "join" || message.action === "create")) {
              initialError = true;
              setSpace(null);
              setEntry(null);
            } else if (message.action === "present" && present.current) {
              clearPresentation();
            }
            break;
        }
      };
      ws.onclose = event => {
        clearInterval(timer);
        if (!active || ws !== socket.current) return;
        media.current?.close();
        media.current = null;
        // A short signaling outage should not require new permissions. Never resume screen sharing.
        if (event.code === 4003 || event.code === 4001 || initialError || attempts >= 5) release();
        else if (joined && requested.type === "join" && requested.resumeKey) {
          clearPresentation();
          for (const track of Object.values(devices.current)) if (track) track.enabled = false;
          paused = {room: lastRoom, key: requested.resumeKey};
          releaseDevices = setTimeout(release, 10000);
        }
        setOnline(false);
        setRemote({});
        pendingInk.current.clear();setSaving(false);
        if(event.code===4001){leave();setError("Your session continued in another tab.");return}
        if(event.code===4003){leave();setError("The host removed you from this room.");return}
        if (!initialError && attempts++ < 5) retry = setTimeout(connect, Math.min(8000, 800 * 2 ** attempts));
        else if (!initialError) {
          setError("The connection is unavailable. Use Reconnect to try again.");
          if (requested === entry) setEntry(null);
        }
      };
    }
    connect();
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(retry);
      socket.current?.close();
      socket.current = null;
      media.current?.close();
      media.current = null;
      release();
      setRemote({});
      setOnline(false);
      setReactions([]);
    };
  }, [entry, fail, send, clearPresentation, stopTracks, setTrack]);

  useEffect(() => {
    if (!present.current || !space || !id || space.presenter !== id || !devices.current.screen) return;
    void media.current?.setTrack("screen", devices.current.screen);
    void media.current?.setTrack("screenAudio", devices.current.screenAudio);
  }, [space?.presenter, id]);

  function leave() {
    clearActiveOwner();
    setCirclePass("");
    setEntry(null);
    setSpace(null);
    setId("");
    setError("");
    setDeviceBackup(false);setHistory([]);setPointers([]);
  }

  async function openDevice(constraints: MediaStreamConstraints, connection: WebSocket | null) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      // Only retry transient startup failures. A permission refusal must stay final.
      if (!(error instanceof DOMException) || !["AbortError", "NotReadableError"].includes(error.name)) throw error;
      await new Promise(resolve => setTimeout(resolve, 500));
      if (!connection || connection !== socket.current || connection.readyState !== WebSocket.OPEN) throw error;
      return navigator.mediaDevices.getUserMedia(constraints);
    }
  }

  function publishDevice(slot: "camera" | "audio", track: MediaStreamTrack, retry = true) {
    const deviceId = track.getSettings().deviceId;
    const announce = () => send({type:"devices", audio:!!devices.current.audio, video:!!devices.current.camera});
    setTrack(slot, track);
    announce();
    track.addEventListener("ended", async () => {
      const connection = socket.current;
      const current = () => devices.current[slot] === track && socket.current === connection &&
        connection?.readyState === WebSocket.OPEN && track.enabled;
      // One recovery attempt on the exact same device. Never switch inputs or request new permission.
      if (retry && deviceId && current() && navigator.permissions) {
        try {
          const name = slot === "camera" ? "camera" : "microphone";
          const permission = await navigator.permissions.query({name: name as PermissionName});
          if (permission.state === "granted" && current()) {
            const input = {deviceId:{exact:deviceId}};
            const stream = await navigator.mediaDevices.getUserMedia(slot === "camera"
              ? {video:{...cameraSize(group),...input}} : {audio:input});
            const replacement = stream.getTracks()[0];
            if (replacement?.readyState === "live" && current() && permission.state === "granted") {
              publishDevice(slot, replacement, false);
              return;
            }
            stream.getTracks().forEach(t => t.stop());
          }
        } catch { /* Unsupported permission query, hardware removal or revocation. */ }
      }
      if (devices.current[slot] !== track) return;
      setTrack(slot);
      setError(slot === "camera" ? "Camera disconnected. Tap Camera to try again."
        : "Microphone disconnected. Tap Mic to try again.");
      announce();
    }, {once:true});
  }

  async function toggle(slot: Slot) {
    if ((!online && !devices.current[slot]) || busy.current.has(slot)) return;
    if (slot === "screen" && space?.presenter && space.presenter !== id) {
      setError("Someone is already sharing their screen.");
      return;
    }
    if (devices.current[slot]) {
      if (slot === "screen") {
        clearPresentation();
        send({ type: "present", value: false });
      } else {
        setTrack(slot);
        send({ type: "devices", audio: !!devices.current.audio, video: !!devices.current.camera });
      }
      return;
    }
    const activeSocket = socket.current;
    busy.current.add(slot);
    setError("");
    try {
      const stream = slot === "screen"
        ? await captureDisplay({ width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } })
        : await openDevice(slot === "camera"
          ? { video: {deviceId:readLocal("bbtv.camera")?{ideal:readLocal("bbtv.camera")}:undefined,...cameraSize(group) }, audio: false }
          : { audio: {deviceId:readLocal("bbtv.microphone")?{ideal:readLocal("bbtv.microphone")}:undefined}, video: false }, activeSocket);
      const track = slot === "audio" ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];
      if (!track || activeSocket !== socket.current || activeSocket?.readyState !== WebSocket.OPEN) {
        stream.getTracks().forEach(item => item.stop());
        return;
      }
      if (slot === "screen") {
        // Wait for the server to grant the shared screen before transmitting.
        present.current = true;
        const screenAudio = stream.getAudioTracks()[0];
        devices.current = { ...devices.current, screen: track, screenAudio };
        screenAudio?.addEventListener("ended", () => {
          if (devices.current.screenAudio !== screenAudio) return;
          setTrack("screenAudio");
          send({ type: "present", value: true, audio: false });
        });
        setLocal(devices.current);
        send({ type: "present", value: true, audio: !!screenAudio });
        track.addEventListener("ended", () => {
          if (devices.current.screen !== track) return;
          clearPresentation();
          send({ type: "present", value: false });
        });
      } else {
        publishDevice(slot, track);
      }
    } catch (error) {
      if (activeSocket !== socket.current) return;
      if (slot !== "screen" && error instanceof DOMException && ["NotReadableError","AbortError"].includes(error.name)) {
        setError("Device unavailable. Close other apps using it and try again.");
        return;
      }
      setError(slot === "screen" ? "Screen sharing wasn’t started. Try a supported desktop browser." : "BBTV couldn’t access that device. Check the browser’s permissions.");
    } finally {
      busy.current.delete(slot);
    }
  }

  return { file, circlePass, begin, leave, send, toggle, reconnect, space, id, online, persistent, remote, local, offset, error, setError, reactions,pointers,history:versionHistory,saving,deviceBackup, joining: !!entry && !space };
}
