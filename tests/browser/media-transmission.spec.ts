import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window { testPeers: RTCPeerConnection[]; roomSocket?: WebSocket; captures?: MediaStreamTrack[] }
}

// Observe real browser traffic without changing connection, device or signaling behavior.
async function observe(page: Page) {
  await page.addInitScript(() => {
    window.testPeers = [];
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(configuration?: RTCConfiguration) {
        super(configuration);
        window.testPeers.push(this);
      }
    };
  });
}

async function samples(page: Page) {
  return page.evaluate(async () => Promise.all(window.testPeers.map(async (pc, id) => {
    if (pc.connectionState === "closed") return null;
    const stats = await pc.getStats();
    let audio = 0, video = 0, relay = false;
    stats.forEach(stat => {
      if (stat.type === "inbound-rtp") {
        if (stat.kind === "audio") audio += stat.bytesReceived || 0;
        if (stat.kind === "video") video += stat.bytesReceived || 0;
      }
      if (stat.type === "transport" && stat.selectedCandidatePairId) {
        const pair = stats.get(stat.selectedCandidatePairId);
        relay = stats.get(pair?.localCandidateId)?.candidateType === "relay";
      }
    });
    return { id, audio, video, relay, state: pc.connectionState, signaling: pc.signalingState,
      tracks: pc.getTransceivers().map(t => [t.mid,t.sender.track?.kind,t.receiver.track.muted]) };
  }))).then(rows => rows.filter(row => !!row));
}

async function checkMedia(page: Page, count: number) {
  const previous = await samples(page);
  await expect.poll(async () => {
    const rows = await samples(page);
    if (rows.length !== count) return rows;
    return rows.every(row => {
      const old = previous.find(other => other.id === row.id);
      return row.state === "connected" && row.audio > (old?.audio || 0) &&
        row.video > (old?.video || 0) && (process.env.BBTV_ICE_POLICY !== "relay" || row.relay);
    }) || rows;
  }, { timeout: 25000, message: "Each peer must deliver inbound audio and video" }).toBe(true);
}

test("Spaces delivers live audio and video in all twelve directions", async ({page,browser}) => {
  test.setTimeout(150000);
  const names = ["Alex","Sam","Noa","Priya"];
  const contexts = await Promise.all(names.slice(1).map(() => browser.newContext({
    viewport: page.viewportSize(), permissions:["camera","microphone"]
  })));
  const pages = [page];
  try {
    pages.push(...await Promise.all(contexts.map(c => c.newPage())));
    await Promise.all(pages.map(observe));
    await page.goto("/spaces?mode=meet");
    await page.getByLabel("Your name").fill(names[0]);
    await page.getByLabel("Room name").fill("Four-way media check");
    await page.getByRole("button",{name:"Create room",exact:true}).click();
    await page.getByRole("button",{name:"Invite",exact:true}).click();
    const invite = await page.getByRole("textbox",{name:"Room invite link"}).inputValue();
    await page.getByRole("button",{name:"Close invite"}).click();
    await Promise.all(pages.slice(1).map(async (guest,i) => {
      await guest.goto(invite);
      await guest.getByLabel("Your name").fill(names[i+1]);
      await guest.getByRole("button",{name:"Join room",exact:true}).click();
    }));
    await expect(page.getByText("4 of 4 seats")).toBeVisible({timeout:15000});
    await Promise.all(pages.map(async p => {
      for (const name of ["Camera","Mic"]) {
        const button = p.getByRole("button",{name,exact:true});
        await button.click({timeout:15000});
        await expect(button).toHaveAttribute("aria-pressed","true",{timeout:12000});
      }
    }));
    await Promise.all(pages.map(p => checkMedia(p,3)));
    await Promise.all(pages.map((p,i) => Promise.all(names.filter((_,j) => j !== i).map(name =>
      expect.poll(() => p.getByLabel(name+" camera",{exact:true}).evaluate((v: HTMLVideoElement) => v.videoWidth),{timeout:16000}).toBeGreaterThan(0)
    ))));
    await Promise.all(pages.map(p => checkMedia(p,3)));
  } catch (error) {
    const diagnostics = await Promise.all(pages.map(async (p,i) => ({
      participant: names[i],
      devices: await Promise.all(["Camera","Mic"].map(name =>
        p.getByRole("button",{name,exact:true}).evaluate((button: HTMLButtonElement) => ({
          name: button.textContent, pressed: button.getAttribute("aria-pressed"), disabled: button.disabled
        }), undefined, {timeout:1000}).catch(() => ({name, unavailable:true}))
      )),
      alerts: await p.getByRole("alert").allTextContents().catch(() => [])
    })));
    console.error("Four-way media failure", JSON.stringify(diagnostics));
    throw error;
  } finally { await Promise.all(contexts.map(c => c.close())); }
});

test("Brief network loss resumes only devices left on", async ({page}) => {
  await page.addInitScript(() => {
    const state = window;
    state.captures = [];
    window.WebSocket = class extends WebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (this.url.endsWith("/spaces-ws")) state.roomSocket = this;
      }
    };
    const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let first = true;
    navigator.mediaDevices.getUserMedia = async constraints => {
      if (first) {
        first = false;
        throw new DOMException("Device starting", "NotReadableError");
      }
      const stream = await capture(constraints);
      state.captures!.push(...stream.getTracks());
      return stream;
    };
  });
  await page.goto("/spaces?mode=meet");
  await page.getByLabel("Your name").fill("Alex");
  await page.getByLabel("Room name").fill("Recovery check");
  await page.getByRole("button",{name:"Create room",exact:true}).click();
  const mic = page.getByRole("button",{name:"Mic",exact:true});
  const camera = page.getByRole("button",{name:"Camera",exact:true});
  for (const button of [camera,mic]) {
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed","true",{timeout:12000});
  }
  const tracks = () => page.evaluate(() =>
    window.captures!.map(t => [t.kind,t.enabled,t.readyState]));
  await page.evaluate(() => window.roomSocket!.close());
  await expect.poll(tracks).toEqual([["video",false,"live"],["audio",false,"live"]]);
  await mic.click();
  await expect.poll(tracks,{timeout:12000}).toEqual([["video",true,"live"],["audio",false,"ended"]]);
  await expect(mic).toHaveAttribute("aria-pressed","false");
  await expect(camera).toHaveAttribute("aria-pressed","true");
  // Simulate the browser reporting hardware loss without revoking permission.
  await page.evaluate(() => {
    const camera = window.captures![0];
    camera.stop();
    camera.dispatchEvent(new Event("ended"));
  });
  await expect.poll(tracks,{timeout:12000}).toEqual([
    ["video",true,"ended"],["audio",false,"ended"],["video",true,"live"]
  ]);
  await camera.click();
  await expect(camera).toHaveAttribute("aria-pressed","false");
});

test("Classic delivers live audio and video in both directions", async ({page,browser}) => {
  const context = await browser.newContext({permissions:["camera","microphone"],viewport:page.viewportSize()});
  try {
    const guest = await context.newPage();
    const pages = [page,guest];
    await Promise.all(pages.map(observe));
    await page.goto("/classic");
    await page.getByLabel("Your name").fill("Alex");
    await page.getByRole("button",{name:"Start movie night"}).click();
    await page.getByRole("button",{name:"Invite",exact:true}).click();
    const invite = await page.getByLabel("Invitation link").inputValue();
    await page.getByRole("button",{name:"Close invitation"}).click();
    await guest.goto(invite);
    await guest.getByLabel("Your name").fill("Sam");
    await guest.getByRole("button",{name:"Join movie night"}).click();
    await Promise.all(pages.map(p => p.getByRole("button",{name:"Enable call",exact:true}).click()));
    await Promise.all(pages.map(p => checkMedia(p,1)));
    await Promise.all(pages.map(p => expect.poll(() =>
      p.locator(".call-tile").first().locator("video").evaluate((v:HTMLVideoElement) => v.videoWidth),
      {timeout:15000}).toBeGreaterThan(0)));
    await Promise.all(pages.map(p => checkMedia(p,1)));
  } finally { await context.close(); }
});
