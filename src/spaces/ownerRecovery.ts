// Same-tab refresh recovery only. Do not write owner credentials into localStorage,
// a URL, or the durable private-room history. Explicit leave/clear removes the record.
export const OWNER_RECOVERY_KEY = "bbtv.active-owner.v1";
const lifetime = 12 * 60 * 60 * 1000;
const roomPattern = /^[a-f0-9]{24}$/;
const secretPattern = /^[a-f0-9]{48}$/;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type OwnerRecovery = { room: string; invite: string; ownerKey: string; resumeKey: string; expires: number };

function valid(value: unknown): value is OwnerRecovery {
  if (typeof value !== "object" || value === null) return false;
  const r = value as OwnerRecovery;
  return typeof r.room === "string" && roomPattern.test(r.room) && typeof r.invite === "string" && roomPattern.test(r.invite)
    && typeof r.ownerKey === "string" && secretPattern.test(r.ownerKey) && typeof r.resumeKey === "string" && secretPattern.test(r.resumeKey)
    && Number.isFinite(r.expires);
}

export function forgetOwnerRecovery(storage: StorageLike): void {
  try { storage.removeItem(OWNER_RECOVERY_KEY); } catch { /* storage may be disabled */ }
}

export function rememberOwnerRecovery(storage: StorageLike, value: Omit<OwnerRecovery, "expires">, now = Date.now()): void {
  const record = { ...value, expires: now + lifetime };
  if (!valid(record)) return;
  try { storage.setItem(OWNER_RECOVERY_KEY, JSON.stringify(record)); } catch { /* optional recovery */ }
}

export function ownerRecovery(storage: StorageLike, roomOrInvite: string, now = Date.now()): OwnerRecovery | undefined {
  try {
    const record: unknown = JSON.parse(storage.getItem(OWNER_RECOVERY_KEY) || "null");
    if (!valid(record) || record.expires <= now) { forgetOwnerRecovery(storage); return undefined; }
    return record.room === roomOrInvite || record.invite === roomOrInvite ? record : undefined;
  } catch { forgetOwnerRecovery(storage); return undefined; }
}
