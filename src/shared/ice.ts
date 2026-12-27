// Resolve once at startup. Never include these credentials in health or log output.
export function iceConfiguration(env: Record<string, string | undefined>) {
  const urls = (value: string) => value.split(",").map(url => url.trim()).filter(Boolean);
  const stun = urls(env.STUN_SERVERS || "stun:stun.l.google.com:19302");
  if (!stun.length || stun.some(url => !/^stuns?:[^\s/]+$/i.test(url))) {
    throw new Error("Invalid STUN_SERVERS");
  }
  const policy = env.BBTV_ICE_POLICY || "all";
  if (policy !== "relay" && policy !== "all") throw new Error("Invalid BBTV_ICE_POLICY");
  const iceTransportPolicy: RTCIceTransportPolicy = policy;
  const iceServers: RTCIceServer[] = [{ urls: stun }];
  const primary = env.BBTV_TURN_URL || env.BBTV_TURN_USER || env.BBTV_TURN_PASSWORD;
  const turn = urls((primary ? env.BBTV_TURN_URL : env.TURN_SERVER_URL) || "");
  const username = primary ? env.BBTV_TURN_USER : env.TURN_USERNAME;
  const credential = primary ? env.BBTV_TURN_PASSWORD : env.TURN_CREDENTIAL;
  if (turn.length || username || credential || policy === "relay") {
    if (!turn.length || !username?.trim() || !credential ||
        turn.some(url => !/^turns?:[^\s/@?#]+(?:\?transport=(?:udp|tcp))?$/i.test(url))) {
      throw new Error("Set valid TURN URLs, username and password together");
    }
    iceServers.push({ urls: turn, username, credential });
  }
  return { iceServers, iceTransportPolicy };
}
