# BBTV 2.0 — Together development checkpoint

This checkpoint continues the supplied BBTV source and includes the preceding Phase 1 security/avatar update. Google OAuth has been paused at the user's request. The unfinished prototype is kept outside this active project; no Google account is required, and no OAuth credentials or code are bundled here. Nothing has been pushed to GitHub or deployed to Render.

## New room features

| Area | Implementation |
| --- | --- |
| Family Circle | Reusable capability invitation, hashed pass in SQLite, owner-only rotation, explicit private owner recovery key, persistent room rejoin. No individual identity or member revocation until account/membership work resumes. A rotated pass does not eject live attendees. |
| Celebrations | Owner creates/edits/removes up to 20 one-time birthday, anniversary or gathering events. Attendees see local-time countdowns and can export an .ics reminder. The server withholds a scheduled direct HTTPS video link until the reveal time. The host can load the revealed AV into synchronized Watch; guests ready explicitly. No AV editor, upload, background push or celebration-specific scheduled mail. |
| Game Night | Three-in-a-row (two active players) and Family Trivia (two to four), with shared authoritative state, score/turn validation and host game management. Games are ephemeral. |
| Meet recording | All connected attendees must agree; any attendee can withdraw. Membership changes or leaving Meet cancel. Host-side camera/microphone tile recording via browser MediaRecorder, capped at 30 minutes or roughly 200 MB. Local file only. No shared screen/whiteboard capture, no server uploads. |
| Meet transcript | Shared timestamped manually submitted captions, optional microphone dictation into a draft on supporting browsers, text export, host clear. Not automatic multi-speaker transcription or AI summaries. |

## Validation

On the installed Node v25.6.1 workstation, `npm test` passed all 24 tests, including the Phase 1 tests, game turn/answer rules, SQLite family pass rotation, scheduled media privacy and meeting consent rules. Node syntax checks passed on the new/modified non-JSX TypeScript files and the added integration/browser test source. The actual full React type check, production build, WebSocket integration tests and Playwright browser tests could not execute because `npm ci --offline` failed with ENOTCACHED (`ws-8.22.0.tgz` was unavailable). The browser audio/video recording and dictation paths remain unverified. The archive includes new integration and desktop/mobile browser tests to run in the repository's normal environment.

## Deployment checks

1. Use Node 24 and run `npm ci`, `npm run lint`, `npm test`, `npm run test:integration`, and `npm run test:browser` with Chromium installed.
2. Test a family pass after everyone leaves, after restart, and after the owner rotates it. Confirm the server's SQLite path is on persistent storage. Use a dedicated family room rather than reusing unrelated study/meet content.
3. Test scheduled events across different time zones, confirm the surprise URL is absent before reveal, and play a direct user-authorized MP4/WebM after reveal using the existing Watch readiness flow.
4. Test two real devices for game synchronization, recording consent, refusal/withdrawal, reconnecting, actual camera/microphone capture, downloadable files and browser speech support. Explicitly check that no capture starts before consent or continues in the app after a consent session ends.
5. Back up existing SQLite data before deployment. The new tables are additive; normal database backup files contain circle and celebration data including unreleased AV URLs. Protect those files. Existing room JSON/private snapshots intentionally do not include family pass secrets, celebration records or meeting captures.

The existing four-person WebRTC mesh remains unchanged; scaling beyond four simultaneous attendees requires separate architecture and network testing. Real calendar reminders depend on each member importing and saving the calendar event. Browser APIs and autoplay restrictions remain relevant.
