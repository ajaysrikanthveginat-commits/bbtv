import test from "node:test";
import assert from "node:assert/strict";
import { forgetOwnerRecovery, ownerRecovery, rememberOwnerRecovery, OWNER_RECOVERY_KEY } from "../src/spaces/ownerRecovery.ts";

function storage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } };
}

test("restore only the current owner session from its room or invitation", () => {
  const tab = storage(), unrelatedTab = storage();
  const record = { room: "a".repeat(24), invite: "b".repeat(24), ownerKey: "c".repeat(48), resumeKey: "d".repeat(48) };
  rememberOwnerRecovery(tab, record, 1000);
  assert.equal(ownerRecovery(tab, record.invite, 1001)?.ownerKey, record.ownerKey);
  assert.equal(ownerRecovery(tab, record.room, 1001)?.resumeKey, record.resumeKey);
  assert.equal(ownerRecovery(tab, "f".repeat(24), 1001), undefined);
  assert.equal(ownerRecovery(unrelatedTab, record.invite, 1001), undefined);
  forgetOwnerRecovery(tab);
  assert.equal(ownerRecovery(tab, record.invite, 1001), undefined);
});

test("invalid or expired recovery records fail closed", () => {
  const tab = storage();
  const record = { room: "a".repeat(24), invite: "b".repeat(24), ownerKey: "c".repeat(48), resumeKey: "d".repeat(48) };
  rememberOwnerRecovery(tab, { ...record, ownerKey: "invalid" }, 0);
  assert.equal(tab.getItem(OWNER_RECOVERY_KEY), null);
  rememberOwnerRecovery(tab, record, 0);
  assert.equal(ownerRecovery(tab, record.invite, 12 * 60 * 60 * 1000), undefined);
  assert.equal(tab.getItem(OWNER_RECOVERY_KEY), null);
  tab.setItem(OWNER_RECOVERY_KEY, "not json");
  assert.equal(ownerRecovery(tab, record.invite), undefined);
  assert.equal(tab.getItem(OWNER_RECOVERY_KEY), null);
});
