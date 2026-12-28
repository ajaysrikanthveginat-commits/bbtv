# BBTV · Better together

BBTV includes Study, Meet, Watch and Family rooms for up to four people, plus Classic for two-person movie nights. See [the feature guide](BBTV-TOGETHER.md) for private family invitations, celebration reminders, games and consent-based recording. Create a room, send its invitation, choose a direct video link or the built-in preview, and press play when you are both ready.

## Included

- Responsive charcoal and violet interface, invitation dialog, and focused cinema mode.
- Direct HTTPS video playback with server-owned play/pause/seek state and drift correction.
- Two-person readiness check, shared three-second countdown, and take-a-break control.
- Host permission for guest playback controls; volume stays local to each device.
- Real-time chat and quick reactions, camera/microphone toggles, and host screen sharing.
- Session recovery using a per-participant resume token. Playback pauses when someone disconnects.

## Development

Use Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. No Gemini API key is required for these features.

## Production

```sh
npm ci
npm run build
NODE_ENV=production npm start
```

The server uses `PORT` (defaults to 3000) and serves the built frontend, `/ws`, and `/spaces-ws`. Only explicit development (`npm run dev`) starts Vite; a missing production build fails startup. On Render, use build command `npm ci && npm run build`, start command `npm start`, and set `NODE_ENV=production`. Keep a single server instance: rooms are held in memory and end on restart. HTTPS is required for camera, microphone, and screen-sharing APIs outside localhost. Set `APP_URL=https://bbtv.onrender.com` (or your actual HTTPS origin). Additional trusted browser origins can be set as comma-separated full origins in `BBTV_ALLOWED_ORIGINS`. Leave `BBTV_TRUST_PROXY_HOPS=0` until the actual proxy topology and direct-access restrictions are verified; then set the trusted hop count. Otherwise users behind a reverse proxy may share one rate-limit budget. Classic codes now have ten random characters; the old room-existence endpoint always returns 404.

## Validation

```sh
npm run lint
npm test
npm run test:integration
```

The GitHub Actions workflow installs Chromium, exercises desktop and mobile room flows and two-browser playback, and uploads screenshots and traces. To run locally:

```sh
npx playwright install --with-deps chromium
npm run test:browser
```

## Current boundaries

Use direct, browser-supported video URLs with a finite duration, accessible from both devices. YouTube/Netflix page URLs and local-file transfer are not implemented. Screen sharing depends on browser permissions and content restrictions; tab audio support varies by browser. Playback synchronization is approximate.

Classic and Spaces use the same STUN and optional TURN settings. Supply all three BBTV_TURN variables together. Use limited, short-lived relay credentials because joining clients receive them. Set BBTV_ICE_POLICY=relay only when a working relay is available. Automated browser checks do not replace a two-device camera, microphone, and screen-audio check. See [RELEASE-NOTES.md](RELEASE-NOTES.md) for release scope.

## BBTV Spaces pilot

Open `/` or `/spaces` to create a reusable four-seat room. Study opens a handwriting desk, Meet uses a meeting workspace, and Family opens a lounge with video and live reactions. Study and Meet have a shared freehand board with pen, highlighter, calligraphy, eraser, and PNG export. The activity picker changes rooms without ending the call. The server saves the room name, activity, handwriting, notes, and paused watch state in SQLite. Chat, reactions, and hand raises are live-session state. Older `?room=` invitations and `/classic` open the classic watch party.

Use Node 24. Run `npm ci` and `npm run dev`, or `npm run build && npm start`. Run `npm run test:integration` for the WebSocket and restart tests, and `npm run test:browser` with Chromium installed for the complete room flows.

For a durable deployment, set `BBTV_DATABASE` to an absolute SQLite file path on a persistent volume. The default `./data/spaces.sqlite` persists on the same filesystem, which may be replaced during a hosted deployment. The pilot runs as a single application instance. Configure `BBTV_TURN_URL`, `BBTV_TURN_USER`, and `BBTV_TURN_PASSWORD` on a trusted pilot deployment for networks that require relaying. Screen sharing sends the browser-provided display audio separately from the microphone. For movie sound, choose the video’s tab and enable tab audio in the browser picker. Sources without audio remain available as video-only presentations.

Keep the invite URL within the group. Its random ID is the capability required to read or join the room. The room owner's credential is separate and remains in their browser. The host can change activities and moderate questions. If the owner is away, the longest-connected participant coordinates the live session. The verified owner takes precedence when returning. A temporary host cannot read or restore the owner's saved versions.

## Daily room tools

The optional device check previews the selected camera and measures microphone input before joining. The Reconnect control rejoins the same room with devices off. Saved work stays on the board while participants reconnect.

Each room supports six shared handwritten pages, undo/redo, local zoom and pan, and shared pointers. Questions can be pinned to a page and resolved by the host. Meeting participants can focus a camera or enlarge the shared presentation. Family avatars are made from original configurable artwork and can be sent as expressions. The editor now includes six outfits and gentle blinking that respects reduced-motion settings. Existing avatars are compatible. These are browser/room profiles, not a signed-in Google account.

The service commits room changes and the three preceding versions in a SQLite transaction. It also writes a consistent database backup under the database directory's `backups` subdirectory every 15 minutes, keeping seven daily files. Configure `BBTV_DATABASE=/var/data/spaces.sqlite` on an attached persistent Render disk so the database and its backups survive deployments. Files on an ephemeral filesystem can still be lost. A Render paid service and disk must be configured through the hosting account.

Current-visit previews and owner credentials are held in page memory. One active owner session also has a 12-hour same-tab sessionStorage recovery record so refreshing the room link and rejoining with a name can restore verified ownership. Explicitly leaving clears the recovery record; no owner credential is placed in localStorage or an invite URL. This is not cross-device account recovery. Owners can use Saving & backups → Save privately → Create private profile for local recovery. My rooms unlocks up to 12 snapshots per profile in the same browser. PBKDF2-SHA-256 (600,000 iterations, random salt) derives a non-exportable AES-GCM key. Each save uses a fresh IV. The passphrase and profile contents are not sent to BBTV for storage. Opening a copy creates a new server room from the board, notes and cards, with a fresh invitation. This is a manual snapshot, not continuous sync. Losing the passphrase or clearing site data makes the copy unavailable. Downloaded JSON backups are unencrypted. Previously stored browser data is not converted or deleted.

### Invitations and family follow-ups

Spaces issues a random live Room ID separate from the permanent room record. Share only the live link. It expires when the last participant disconnects or the process restarts. Prior links must be replaced. Anyone with a valid link can read the shared room content, including saved cards, across modes. Use a newly created room for each unrelated group. Only the owner can read summaries or restore previous versions. The recent list is per page visit. The owner's browser may retain local recovery data, so use separate browser profiles on shared computers. Download a backup before closing and open it from the new-room form to create a fresh copy.

Meet supports host-assigned timed turns and sends the latest PDF/PPTX (up to 1 MiB) to connected participants. Present slides with screen sharing. Download files only from trusted participants. Handouts do not go into backups.

Family supports shared photo cards, personal calendar downloads and Google Calendar. Optional one-week emails require RESEND_API_KEY and BBTV_MAIL_FROM (verified sender). A short-lived code verifies the recipient before a single reminder is scheduled through Resend. No contact list, board, invite URL or family photos are sent to the mail provider. Codes are in process memory for ten minutes and are lost on restart. Challenges are bound to an active invite, single-use, capped at five wrong attempts, and subject to recipient, invitation, and IP budgets. This feature does not create a permanent account.

## Family Circle, Game Night, and Meet capture

The owner of a Family or Watch room can create a reusable Family Circle invitation. Unlike the live link, the circle link survives empty rooms and server restarts as long as the SQLite database persists. The invite secret is hashed in SQLite; the link uses a URL fragment to avoid sending the secret in the initial HTTP request. Keep it within the family: this is shared-link access, not verified individual membership. Rotating the invitation blocks the previous link from opening the room but does not eject already-connected attendees. The owner can explicitly copy the private permanent room ID and owner key, then use the Reclaim ownership form to return as owner. Never share that key. Each room still supports four concurrent users.

The owner can plan up to 20 one-time birthdays, anniversaries or gatherings with optional direct HTTPS AV links. Times are stored as UTC milliseconds and displayed in each participant's local time zone. A server-side time check keeps the video URL out of room events until the scheduled reveal, including after reopen; the host can then load it into synchronized Watch playback. Everyone still explicitly readies before starting, and the app does not edit or upload AV files. Attendees can individually export a calendar event with a ten-minute reminder; actual calendar notifications depend on their calendar app. No automatic off-device celebration push or email scheduling is implemented. The existing separate one-week email feature is unchanged. Family Circle and celebration tables are included in SQLite database backups, not exported room JSON/private snapshots.

Game Night adds server-authoritative three-in-a-row (two players; others can observe) and five-question Family Trivia (two to four players), usable in Family and Watch while calls continue. Games are live-session only. The host can start/restart/end; trivia answers and scores are server-controlled and correct answers are omitted from client state until reveal.

Meet can request recording. Each connected attendee must explicitly agree before the host can start, and anyone can cancel or withdraw. Member changes, disconnection, switching away from Meet, and the time limit end the consent session. On supported browsers the host's device records the available camera tiles and microphone tracks into a local video file; no screen sharing, whiteboard or unrelated tabs are captured and no recording is uploaded. The in-app recorder cannot prevent independent external recording. Keep the recording device active; background throttling, device changes and browser capabilities can affect capture. The recording is limited to 30 minutes or approximately 200 MB. Verify recording/audio quality on real devices before production.

The shared transcript tool allows timestamped typed captions and optional browser speech dictation of one's own microphone into a reviewable draft. Dictation may use the browser's speech service; the user must opt in. It does not automatically transcribe every speaker. Shared captions are visible to current and later room attendees, live-only, and exportable as text. They clear when leaving Meet, the last participant leaves, or the host clears them. Automated whole-meeting transcription, cloud recordings, AI summaries and authenticated family membership remain future work. Google sign-in has been intentionally paused.
