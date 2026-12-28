# BBTV 2.0 — Phase 1 development checkpoint

This is a working-copy update of the user's supplied BBTV source ZIP, not a deployed release. Original features and artwork are preserved. No credentials or database files are included.

## Implemented

- Classic room codes now use ten cryptographically random characters (50 bits). The unauthenticated room-existence endpoint returns the same 404 for every code.
- Both WebSocket endpoints share the full-origin check. Separate bounded per-address and per-connection abuse budgets protect room creation and joining. Only explicit development starts Vite; production must have a built frontend.
- Spaces distinguishes ownership from the temporary live host. A departing owner's guest can coordinate the live room; private history and restoring saved versions remain owner-only. Owner credentials are verified before owner-session recovery, and duplicate owner sessions without a matching resume key are rejected.
- Same-tab refresh recovery stores a single time-limited owner record in sessionStorage, not localStorage or an invitation link. An explicit rejoin is still required; this is not account-based or cross-device recovery. Explicit leave clears the tab record. The active room still has four seats; this update does not reserve a seat for disconnected owners.
- Reminder verification now has bounded challenge storage, rate limits, invitation binding, a five-attempt limit and single-use verification. Reminder links use the configured HTTPS APP_URL, with the original deployed link as fallback.
- Existing original avatar artwork has six configurable outfits, natural blinking, reduced-motion support and backward-compatible validation. Avatars remain browser/room profiles until account identity is implemented.

## Verification on this workstation

- `npm test`: 16 tests passed (8 existing and 8 added).
- `node --check`: modified non-JSX TypeScript source and modified integration/browser test files passed syntax checks using installed Node v25.6.1.
- Dependency installation was attempted with the offline npm cache, but the `ws` tarball was unavailable. Type checking and production build could not run (`tsc` and `vite` unavailable). Integration/browser regression coverage was added but could not be executed. The browser UI and multi-device behavior remain unverified. No production deployment or remote Git change was made.

## Before merge or deployment

Use Node 24 and execute:

```sh
npm ci
npm run lint
npm test
npm run test:integration
npx playwright install chromium
npm run test:browser
```

Confirm the Render persistent database and TURN configuration, APP_URL and trusted proxy topology. Leave `BBTV_TRUST_PROXY_HOPS=0` until it is safe to trust a known number of hops. Without this configuration, users behind a shared proxy may share an address quota. Non-browser clients do not provide Origin, so this check is not an authentication mechanism. Back up existing data before deploying and smoke-test with two real devices. The new code changes no database schema.

## Next development checkpoints

1. Google OAuth sign-in (server-side verified identity, secure session cookies, logout, account/profile database and Google OAuth configuration). Require Google accounts for permanent membership features; decide whether temporary invited guests may continue to use rooms. Link the existing avatar editor to authenticated profiles.
2. Family Circles (membership invitations and roles, birthday and anniversary calendar, reminders with recipient opt-in, scheduled AV playback/reveal with time zones and access controls; no AV editing).
3. In-room multiplayer games for Family and Watch, with server-authoritative state, scores and accessible controls.
4. Meet recording and transcripts with clear participant consent and recording indicators, authorized storage/access, deletion/retention, transcript export and optional summaries; do not silently record anyone.

These future checkpoints are not implemented in this archive.
