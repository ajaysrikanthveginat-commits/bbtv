import test from "node:test";
import assert from "node:assert/strict";
import { clientAddress, originAllowed, proxyHops, ROOM_ALPHABET, secureRoomCode, WindowLimiter } from "../src/shared/serverSecurity.ts";

test("both WebSocket routes can share a full origin check", () => {
  const request = (origin?: string, host = "bbtv.onrender.com") => ({ headers: { host, origin }, socket: {} });
  const options = { production: true };
  assert.equal(originAllowed(request(), options), true);
  assert.equal(originAllowed(request("https://bbtv.onrender.com"), options), true);
  for (const origin of ["https://evil.example", "http://bbtv.onrender.com", "https://bbtv.onrender.com:444", "null", "https://bbtv.onrender.com/extra", "https://user@bbtv.onrender.com"]) {
    assert.equal(originAllowed(request(origin), options), false, origin);
  }
  assert.equal(originAllowed(request("https://preview.example"), { ...options, allowedOrigins: "https://preview.example" }), true);
  assert.equal(originAllowed(request("http://127.0.0.1:3137", "127.0.0.1:3137"), options), true);
  assert.equal(originAllowed(request("http://localhost:3000", "localhost:3000"), { production: false }), true);
});

test("forwarded addresses are trusted only for explicit right-to-left proxy hops", () => {
  const request = { headers: { "x-forwarded-for": "198.51.100.77, 203.0.113.9, 192.0.2.1" }, socket: { remoteAddress: "::ffff:192.0.2.2" } };
  assert.equal(clientAddress(request, 0), "192.0.2.2");
  assert.equal(clientAddress(request, 1), "192.0.2.1");
  assert.equal(clientAddress(request, 2), "203.0.113.9");
  assert.equal(clientAddress(request, 4), "192.0.2.2");
  assert.equal(clientAddress({ ...request, headers: { "x-forwarded-for": "invalid" } }, 1), "192.0.2.2");
  for (const value of [undefined, "", "true", "-1", "1.5", "999"]) assert.equal(proxyHops(value), 0);
  assert.equal(proxyHops("2"), 2);
});

test("Classic codes use 50 bits of cryptographically sampled, unambiguous characters", () => {
  assert.equal(ROOM_ALPHABET.length, 32);
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const code = secureRoomCode(value => seen.has(value));
    assert.equal(code.length, 10);
    assert.ok([...code].every(value => ROOM_ALPHABET.includes(value)));
    assert.equal(seen.has(code), false);
    seen.add(code);
  }
  let calls = 0;
  secureRoomCode(() => ++calls === 1);
  assert.equal(calls, 2, "regenerate on collision");
});

test("rate limits are independent, bounded, expire, and reject sustained abuse", () => {
  const limiter = new WindowLimiter(2, 100, 2);
  assert.equal(limiter.take("client-A", 0), true);
  assert.equal(limiter.take("client-A", 1), true);
  assert.equal(limiter.take("client-A", 2), false);
  assert.equal(limiter.take("client-B", 3), true);
  assert.equal(limiter.take("client-C", 4), false, "do not grow beyond cap");
  assert.equal(limiter.take("client-C", 101), true, "expired address was reclaimed");
  assert.equal(limiter.take("client-B", 103), true);
});
