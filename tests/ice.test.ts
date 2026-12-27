import { test } from "node:test";
import assert from "node:assert/strict";
import { iceConfiguration } from "../src/shared/ice.ts";

test("default calls can connect directly", () => {
  const ice = iceConfiguration({});
  assert.equal(ice.iceServers.length,1);
  assert.equal(ice.iceTransportPolicy,"all");
});
test("one config handles several relay transports and STUN URLs", () => {
  const ice = iceConfiguration({STUN_SERVERS:"stun:a.test, stun:b.test",BBTV_ICE_POLICY:"relay",
    BBTV_TURN_URL:"turn:a.test:3478?transport=udp, turns:b.test:443?transport=tcp",
    BBTV_TURN_USER:"user",BBTV_TURN_PASSWORD:"sample"});
  assert.equal(ice.iceTransportPolicy,"relay");
  assert.deepEqual(ice.iceServers[0].urls,["stun:a.test","stun:b.test"]);
  assert.deepEqual(ice.iceServers[1].urls,["turn:a.test:3478?transport=udp","turns:b.test:443?transport=tcp"]);
});
test("legacy credentials still work", () => {
  assert.equal(iceConfiguration({TURN_SERVER_URL:"turn:relay.test",TURN_USERNAME:"test",TURN_CREDENTIAL:"sample"}).iceServers[1].username,"test");
});
test("partial settings and invalid policies fail without echoing secrets", () => {
  for (const env of [{BBTV_ICE_POLICY:"relay"},{BBTV_ICE_POLICY:"invalid"},{BBTV_TURN_PASSWORD:"sensitive"},
    {BBTV_TURN_URL:"https://example.test",BBTV_TURN_USER:"user",BBTV_TURN_PASSWORD:"sensitive"},
    {STUN_SERVERS:"https://example.test"}]) assert.throws(() => iceConfiguration(env),
    (err:Error) => !err.message.includes("sensitive"));
});
