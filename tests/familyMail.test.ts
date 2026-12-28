import test from "node:test";
import assert from "node:assert/strict";
import { familyMail } from "../src/spaces/familyMail.ts";

test("family reminder challenges are bounded, invite-bound, single-use, and use APP_URL", async () => {
  const old = { RESEND_API_KEY: process.env.RESEND_API_KEY, BBTV_MAIL_FROM: process.env.BBTV_MAIL_FROM, APP_URL: process.env.APP_URL, BBTV_TRUST_PROXY_HOPS: process.env.BBTV_TRUST_PROXY_HOPS };
  Object.assign(process.env, { RESEND_API_KEY: "test-key", BBTV_MAIL_FROM: "test@example.test", APP_URL: "https://bbtv.example.test", BBTV_TRUST_PROXY_HOPS: "0" });
  let handler: (req: any, res: any) => Promise<void>;
  const outbox: any[] = [];
  let failDelivery = false;
  const app = { get() {}, post(_path: string, callback: typeof handler) { handler = callback; } };
  const stop = familyMail(app as any, () => true, (async (_url: string, options: RequestInit) => {
    if (failDelivery) return new Response(null, { status: 503 });
    outbox.push(JSON.parse(String(options.body)));
    return new Response(null, { status: 200 });
  }) as typeof fetch);
  async function post(body: Record<string, unknown>, address="192.0.2.1") {
    const result: { status: number; data?: any } = { status: 200 };
    const res = { set() { return this; }, sendStatus(status:number) { result.status=status; }, json(data:unknown) { result.data=data; } };
    await handler({ body, is: () => true, headers: {}, socket: { remoteAddress: address } }, res);
    return result;
  }
  try {
    const first = await post({ invite: "invite-A", email: "a@example.test" });
    assert.equal(first.status, 200);
    const challenge = first.data.challenge;
    const code = /Your code is (\d{6})/.exec(outbox.at(-1).text)![1];
    assert.equal((await post({ invite: "invite-B", challenge, code })).status, 400);
    assert.equal((await post({ invite: "invite-A", challenge, code })).data.scheduled, true);
    assert.match(outbox.at(-1).text, /https:\/\/bbtv\.example\.test\/spaces\?mode=family/);
    assert.equal((await post({ invite: "invite-A", challenge, code })).status, 400);
    assert.equal((await post({ invite: "invite-A", email: "b@example.test" })).status, 429);
    const second = await post({ invite: "invite-C", email: "c@example.test" });
    const pin = /Your code is (\d{6})/.exec(outbox.at(-1).text)![1];
    const wrong = pin === "111111" ? "222222" : "111111";
    for (let i=0; i<5; i++) assert.equal((await post({ invite: "invite-C", challenge: second.data.challenge, code: wrong })).status, 400);
    assert.equal((await post({ invite: "invite-C", challenge: second.data.challenge, code: pin })).status, 400);
    failDelivery = true;
    assert.equal((await post({ invite: "invite-D", email: "d@example.test" })).status, 503);
    failDelivery = false;
    assert.equal((await post({ invite: "invite-E", email: "e@example.test" }, "192.0.2.2")).status, 200);
  } finally {
    stop();
    for (const [key,value] of Object.entries(old)) if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
});
