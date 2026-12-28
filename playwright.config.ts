import { defineConfig } from "@playwright/test";

const port = process.env.BBTV_TEST_PORT || "3141";
// Give each project its own server, SQLite state and rate-limit budget.
const mobilePort = String(Number(port) + 1);
const origin = (p: string) => "http://127.0.0.1:" + p;
const offline = process.env.BBTV_OFFLINE_TESTS === "1";
const relay = process.env.BBTV_ICE_POLICY === "relay";
if (relay && offline) throw new Error("Relay tests need access to your TURN provider.");

export default defineConfig({
  testDir: "./tests/browser", timeout: 90000, retries: 0, workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
      args: [
        "--disable-background-networking", "--disable-component-update", "--disable-sync", "--metrics-recording-only",
        ...(offline ? ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"] : []),
        "--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"
      ]
    },
    permissions: ["camera","microphone"],
    trace: relay ? "off" : "retain-on-failure", screenshot: "only-on-failure"
  },
  webServer: [port, mobilePort].map(serverPort => ({
    command: "node dist/server.cjs", url: origin(serverPort) + "/api/health", reuseExistingServer: false,
    env: {
      NODE_ENV: "production", PORT: serverPort, BBTV_DATABASE: ":memory:", RESEND_API_KEY: "",
      ...(!relay ? {
        STUN_SERVERS: "stun:127.0.0.1:3478", BBTV_TURN_URL: "", BBTV_TURN_USER: "", BBTV_TURN_PASSWORD: "",
        TURN_SERVER_URL: "", TURN_USERNAME: "", TURN_CREDENTIAL: "", BBTV_ICE_POLICY: "all"
      } : {})
    }
  })),
  projects: [
    {name:"desktop",use:{baseURL:origin(port),viewport:{width:1440,height:1000}}},
    {name:"mobile",use:{baseURL:origin(mobilePort),viewport:{width:390,height:844},isMobile:true,hasTouch:true}}
  ]
});
