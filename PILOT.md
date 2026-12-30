# BBTV Spaces pilot

## Before inviting groups

- Use one server instance and a mounted persistent volume. Point BBTV_DATABASE to a writable path on that volume, for example /var/data/spaces.sqlite. Keep the backups directory there too. Copy backups off the volume securely and test restoring to a separate database. Never put credentials in a room link.
- On the deployed host, start a test session, save a drawing and a recap, privately download the owner key and permanent ID, then restart and redeploy separately. Reopen through Join by link with the permanent ID and Reclaim ownership. Check the drawing and recap. Old guest invitations should fail. Issue a new guest invite.
- Configure BBTV_TURN_URL, BBTV_TURN_USER and BBTV_TURN_PASSWORD as host secrets. Test with BBTV_ICE_POLICY=relay on staging, then repeat with the normal all policy. Verify two-way sound and video on an iPhone and Android on separate cellular networks. Test denying camera access, switching networks, leaving the browser in the background and returning. Check that a disconnected user can rejoin and acknowledge that mic and camera may need turning back on.
- Confirm a named pilot contact, reporting channel, handling of deletion requests, retention period and review of the privacy page before recruitment. Explain that session material stays in the room. Use fictional study material and no sensitive information. Obtain participant consent for the limited observations below. Do not record calls.

## Two weeks with 5–10 groups

Use groups of two to four adults who already study together. Give each group a random label. Keep this log private. Leave names, messages, invite links, keys and study content out of it.

Day 1 — Ask one member to host and another to join by phone. Observe without coaching. Ask the group to choose a real goal, set the timer, sketch a solution, explain it from memory and save a recap. Let the host save recovery details. Record whether each step worked. If they get stuck, help and mark the step as assisted.

Days 2–14 — Send no reminders, prompts or return incentives. Respond to support and safety requests. Flag sessions prompted by support separately.

Day 15 — Ask each group once about dates of use, whether at least two members studied together again, whether they opened the earlier recap, what was frustrating and what brought them back. Record no response as unknown. Use self-reports and date checks on consenting hosts' devices. No hidden usage tracking.

## Report

Use pilot-log.csv with one row per group. Report unprompted week-two returns as groups with a self-initiated study session involving at least two members during days 8–14 divided by all enrolled groups. Also report the count with no follow-up data, failed or assisted joins, dropped calls, lost notes and recap completion. Keep first-week return counts separate. Show counts alongside percentages. This is a small usability pilot. Investigate every lost recap or access failure before advertising.
