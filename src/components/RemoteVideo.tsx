import { useRemoteTrack } from "../shared/useRemoteTrack";
import { Volume2, User } from 'lucide-react';

interface RemoteVideoProps {
  stream: MediaStream | null;
  remoteUserId: string | null;
  localStreamId: string | null;
  userName?: string;
  className?: string;
  onInviteClick?: () => void;
}

export function RemoteVideo({
  stream,
  remoteUserId,
  userName = 'Remote Friend',
  className = '',
  onInviteClick,
}: RemoteVideoProps) {
  const camera = useRemoteTrack<HTMLVideoElement>(stream?.getVideoTracks()[0], true);
  const sound = useRemoteTrack<HTMLAudioElement>(stream?.getAudioTracks()[0], false);
  const showVideo = camera.visible;
  return <div className={`call-tile ${className}`}>
    <div className="call-viewport">
      <audio ref={sound.ref} autoPlay playsInline className="hidden" />
      <video ref={camera.ref} aria-label="Remote camera" autoPlay playsInline muted className={!showVideo ? 'call-video-hidden' : ''} />
      {!showVideo && <div className="call-placeholder"><User size={24}/><span>{remoteUserId ? 'Together, camera optional' : 'A seat for your friend'}</span>
        {!remoteUserId && onInviteClick && <button className="call-invite" onClick={onInviteClick}>Invite a friend</button>}
      </div>}
      {sound.blocked && <button className="call-audio-unblock" onClick={sound.resume}><Volume2 size={14}/> Tap to hear your friend</button>}
    </div>
    <div className="call-caption"><span>{remoteUserId ? userName : 'Your friend'}</span><small>{remoteUserId ? 'In the room' : 'Seat available'}</small></div>
  </div>;
}
