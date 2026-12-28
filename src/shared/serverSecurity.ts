import { randomInt } from "node:crypto";
import { isIP } from "node:net";

type RequestInfo = {
  headers: { host?: string; origin?: string; "x-forwarded-for"?: string | string[]; "x-forwarded-proto"?: string | string[] };
  socket: { remoteAddress?: string; encrypted?: boolean };
};

/** Configure only for a deployment with a known, trusted reverse-proxy chain. */
export function proxyHops(value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) return 0;
  const hops = Number(value);
  return Number.isInteger(hops) && hops >= 0 && hops <= 10 ? hops : 0;
}

function normalAddress(value: string): string | undefined {
  const address = value.trim();
  const mapped = address.startsWith("::ffff:") ? address.slice(7) : address;
  if (isIP(mapped)) return mapped.toLowerCase();
  return isIP(address) ? address.toLowerCase() : undefined;
}

/** Read the client identity counting from the trusted socket, not the spoofable left edge. */
export function clientAddress(request: RequestInfo, hops = 0): string {
  const direct = normalAddress(request.socket.remoteAddress || "") || "unknown";
  if (!hops) return direct;
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded !== "string" || forwarded.length > 4096) return direct;
  const chain = forwarded.split(",");
  if (chain.length < hops) return direct;
  const trustedSegment = chain.slice(-hops).map(normalAddress);
  return trustedSegment.every(Boolean) ? trustedSegment[0]! : direct;
}

function parseOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return undefined;
    return url.origin;
  } catch { return undefined; }
}

/** The origin check protects browser connections; it is not client authentication. */
export function originAllowed(request: RequestInfo, options: { production: boolean; allowedOrigins?: string; appUrl?: string; trustHops?: number }): boolean {
  if (request.headers.origin === undefined) return true; // non-browser clients
  const origin = parseOrigin(request.headers.origin);
  if (!origin) return false;
  const allowed = [options.appUrl, ...(options.allowedOrigins || "").split(",")].map(value => parseOrigin(value?.trim()));
  if (allowed.includes(origin)) return true;
  const host = request.headers.host;
  if (!host || /[\s/\\@?#]/.test(host)) return false;
  const forwardedProto = options.trustHops && typeof request.headers["x-forwarded-proto"] === "string"
    ? request.headers["x-forwarded-proto"].split(",").at(-1)?.trim() : undefined;
  // Production deployments terminate HTTPS at a proxy. Local production smoke tests use an HTTP loopback.
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  const scheme = request.socket.encrypted ? "https" : (forwardedProto === "https" || forwardedProto === "http") ? forwardedProto : options.production && !loopback ? "https" : "http";
  return parseOrigin(`${scheme}://${host}`) === origin;
}

export const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function secureRoomCode(inUse: (code: string) => boolean, length = 10): string {
  for (;;) {
    const code = Array.from({ length }, () => ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length)]).join("");
    if (!inUse(code)) return code;
  }
}

/** Bounded fixed-window budget. Expired entries are collected; saturated maps reject new keys. */
export class WindowLimiter {
  private windows = new Map<string, { count: number; until: number }>();
  private readonly limit: number;
  private readonly duration: number;
  private readonly maxKeys: number;
  constructor(limit: number, duration: number, maxKeys = 10_000) { this.limit=limit; this.duration=duration; this.maxKeys=maxKeys; }
  take(key: string, now = Date.now()): boolean {
    const previous = this.windows.get(key);
    if (previous && previous.until > now) {
      if (previous.count >= this.limit) return false;
      previous.count++;
      return true;
    }
    if (this.windows.size >= this.maxKeys) this.prune(now);
    if (this.windows.size >= this.maxKeys) return false;
    this.windows.set(key, { count: 1, until: now + this.duration });
    return true;
  }
  prune(now = Date.now()): void {
    for (const [key, window] of this.windows) if (window.until <= now) this.windows.delete(key);
  }
}
