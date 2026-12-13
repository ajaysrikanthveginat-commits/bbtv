import {useEffect,useRef,useState} from "react";
import {LockKeyhole,X} from "lucide-react";
import {saveShelf,unlock,type Shelf} from "./locker";
import {roomDocument,validBackup} from "./documents";
import type {Space,RoomDocument} from "./protocol";

export function PrivateRooms({space,restore}:{space?:Space;restore?:(doc:RoomDocument,name:string)=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  const [create,setCreate]=useState(false),[busy,setBusy]=useState(false);
  const [shelf,setShelf]=useState<Shelf>();
  const [notice,setNotice]=useState(""),[name,setName]=useState("");
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!visible)return;
    const close=()=>modal.current?.close();
    const timeout=setTimeout(close,120000);
    window.addEventListener("pagehide",close);
    return ()=>{clearTimeout(timeout);window.removeEventListener("pagehide",close)};
  },[visible]);
  function reset(){
    setVisible(false);setShelf(undefined);setNotice("");setName("");setCreate(false);
  }
  return <>
    <button type="button" className="space-button private-open" onClick={()=>{setVisible(true);modal.current?.showModal()}}><LockKeyhole size={15}/>{space?"Save privately":"My rooms"}</button>
    <dialog className="space-invite private-rooms" ref={modal} onClose={reset}>
      <button className="space-icon invite-close" aria-label="Lock and close" onClick={()=>modal.current?.close()}><X size={18}/></button>
      <span className="spaces-overline">PRIVATE · THIS BROWSER</span>
      <h2>{space?"Save a copy":"My rooms"}</h2>
      {visible&&!shelf&&<form onSubmit={async e=>{
        e.preventDefault();
        if(busy)return;
        const form=new FormData(e.currentTarget),profile=String(form.get("profile")),pass=String(form.get("secret"));
        if(!profile.trim()){setNotice("Enter a profile name.");return}
        if(create&&pass!==form.get("again")){setNotice("The passphrases do not match.");return}
        setBusy(true);setNotice("");
        try{
          const unlocked=await unlock(profile,pass,create);
          if(space){
            const doc=roomDocument(space);
            if(!validBackup({format:"bbtv-room",document:doc})||new Blob([JSON.stringify(doc)]).size>1400000)throw new Error("This room is too large to restore.");
            await saveShelf(unlocked,[doc,...unlocked.rooms.filter(d=>d.id!==doc.id)]);
            if(modal.current?.open){setNotice("Saved on this device. Unlock My rooms on the home page to open a fresh copy.");setVisible(false)}
          }else if(modal.current?.open)setShelf(unlocked);
        }catch(error){if(modal.current?.open)setNotice(error instanceof Error?error.message:"Storage unavailable.")}
        finally{setBusy(false)}
      }}>
        <p>{space?"Save the current board, notes and cards. Saving again replaces this room’s copy.":"Unlock a profile created under Saving & backups in a room you host."}</p>
        <label>Private profile<input name="profile" required maxLength={64} autoComplete="off"/></label>
        <label>Passphrase<input name="secret" type="password" required minLength={12} maxLength={200} placeholder="12 or more characters" autoComplete={create?"new-password":"current-password"}/></label>
        {create&&<label>Repeat passphrase<input name="again" type="password" required autoComplete="new-password"/></label>}
        <p>Clearing site data or losing your passphrase makes these copies unavailable. Download a separate backup for other devices.</p>
        <button className="space-button solid" disabled={busy}>{busy?"Working…":create?"Create and save":space?"Unlock and save":"Unlock rooms"}</button>
        {space&&<button type="button" className="space-text-button" disabled={busy} onClick={()=>{setCreate(!create);setNotice("")}}>{create?"Use an existing profile":"Create private profile"}</button>}
      </form>}
      {shelf&&<>
        <p>Open a copy with a new invite. Guests you invite can see the restored content. This panel locks after two minutes.</p>
        <label>Display name<input maxLength={32} value={name} onChange={e=>setName(e.target.value)} autoComplete="off"/></label>
        {!shelf.rooms.length&&<p>No saved rooms yet.</p>}
        {shelf.rooms.map(doc=><article key={doc.id}>
          <strong>{doc.name}</strong><small>{doc.mode} · {doc.pages.length} pages · {doc.cards?.length||0} cards</small>
          <button className="space-button solid" disabled={!name.trim()||busy} onClick={()=>{modal.current?.close();restore?.(doc,name.trim())}}>Open copy</button>
          <button className="space-text-button" disabled={busy} onClick={async()=>{
            if(!confirm("Remove this saved copy from the profile?"))return;
            setBusy(true);
            try{const next=await saveShelf(shelf,shelf.rooms.filter(d=>d.id!==doc.id));if(modal.current?.open)setShelf(next)}
            catch{setNotice("Couldn’t remove this copy. Unlock again.")}
            finally{setBusy(false)}
          }}>Remove</button>
        </article>)}
      </>}
      {notice&&<p role="status">{notice}</p>}
    </dialog>
  </>;
}
