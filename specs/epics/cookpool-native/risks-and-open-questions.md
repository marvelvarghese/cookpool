# cookpool-native — risks and open questions

1. **The harness needs a signed-in session.** Earlier epics couldn't check stage in a browser for want of one. *Ask:* the owner creates a stage test account (or a passkey-less test sign-in limited to stage) whose session NV-2 stores as a CI secret. *Default:* NV-2 runs signed-out journeys only until it exists, and says so.
2. **iOS limits a web app.** No Vibration API, push only once installed (16.4+), View Transitions only on 18+. *Mitigation:* NV-10's iOS 18 switch trick, graceful fallbacks already in place; the phone pass lists what iOS can't do. If the gaps matter, revisit a native shell after NV7.
3. **iOS can evict IndexedDB and caches** after weeks without use. *Mitigation:* NV-4 treats the persisted cache as a hint; the app still works from the network.
4. **Outbox duplicates or conflicts.** *Mitigation:* device idempotency keys, only append-style writes queued, failures surface as Needs you rows; no offline edits or deletes.
5. **Pinch-zoom is disabled** (`userScalable: false`), which helps the app feel native but blocks low-vision users; native apps honour the OS text size instead. *Ask:* allow zoom, or keep it off and add a text-size setting in You. *Default:* unchanged until the owner decides.
6. **Collisions with CV-17**, still landing on the same kit. *Mitigation:* rebase before each PR; NV departures numbered in this epic only.
7. **Push needs the VAPID secret** (owner's credential). *Default:* NV-15 builds and tests everything, sending stays off.
8. **React/Next upgrade (NV-6) could break pages-as-files or the SW build-ID check.** *Mitigation:* its own PR, NV-2 on stage before merge.
