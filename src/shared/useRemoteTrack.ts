import { useEffect, useRef, useState } from "react";

// A camera must render even when the pre-negotiated audio receiver has no packets.
// Key each binding by track identity so a fresh MediaStream wrapper never resets playback.
export function useRemoteTrack<T extends HTMLMediaElement>(track: MediaStreamTrack | undefined, muted: boolean) {
  const ref = useRef<T>(null);
  const [blocked, setBlocked] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = ref.current;
    setBlocked(false);
    setVisible(false);
    if (!target || !track || track.readyState === "ended") return;
    let active = true;
    function update() {
      if (!active || !target || !track) return;
      setVisible(!track.muted && track.readyState === "live" &&
        target instanceof HTMLVideoElement && target.videoWidth > 0);
    }
    const play = () => {
      update();
      void target.play().then(() => {
        if (active) { setBlocked(false); update(); }
      }).catch(error => {
        if (active && error.name === "NotAllowedError") setBlocked(true);
      });
    };
    target.muted = muted;
    target.srcObject = new MediaStream([track]);
    track.addEventListener("unmute", play);
    track.addEventListener("mute", update);
    track.addEventListener("ended", update);
    target.addEventListener("playing", update);
    target.addEventListener("resize", update);
    target.addEventListener("loadedmetadata", update);
    play();
    return () => {
      active = false;
      track.removeEventListener("unmute", play);
      track.removeEventListener("mute", update);
      track.removeEventListener("ended", update);
      target.removeEventListener("playing", update);
      target.removeEventListener("resize", update);
      target.removeEventListener("loadedmetadata", update);
      target.srcObject = null;
    };
  }, [track, muted]);
  const resume = () => {
    const target = ref.current;
    if (target) void target.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  };
  return { ref, visible, blocked, resume };
}
