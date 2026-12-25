# cookpool-native — implementation status

| Milestone | State | PRs |
|---|---|---|
| NV0 — the spec | ✅ done | NV-1 (#268) |
| NV1 — measured on a phone | ✅ done | NV-2 (#271): the phone harness; NV-3 (this PR): field vitals |
| NV2 — instant | ✅ done | NV-4 (#284): the app opens with your data and warms the tabs; NV-5 (#285): lighter tabs and a JS budget; NV-17 (#287): a lighter shared chunk and the module report; NV-6 (this PR): stable React and Next |
| NV3 — follows the finger | 🟡 in progress | NV-7 (#278): canvas sheets, panels and the amount sheet drag down to close |
| NV4 — you can feel it | ⏳ planned | |
| NV5 — works with no network | ⏳ planned | |
| NV6 — part of the phone | ⏳ planned | |
| NV7 — the phone pass | ⏳ planned | |
| NV8 — a native Android app | 🟡 in review | NV-18 (this PR): the app in `apps/native`, tested on an emulator against a local server; not released |

## Budgets

| Measure | Target | Baseline (NV-3) | Now | Real iPhone | Real Android |
|---|---|---|---|---|---|
| Warm launch → data painted | ≤ 400 ms, no skeleton | | | | |
| Cold launch LCP p75 | ≤ 2.5 s | | | | |
| INP p75 | ≤ 200 ms | | | | |
| CLS | ≤ 0.05 | | | | |
| Tap → response | ≤ 16 ms | | | | |
| Longest frame in a drag/transition | ≤ 32 ms | | | | |
| Tab switch → painted | ≤ 300 ms | | | | |
| Tab-route JS (gzip) | baseline −25% | Home 344, Kitchen 347, Money 269, You 444 kB | Home 328 (−5%), Kitchen 326 (−6%), Money 234 (−13%), You 353 (−20%) kB (NV-17) | | |

## Departures from design.md

1. **NV-2 drives the deployed app, not a pull request's build.** A pull request deploys nothing here (stage and prod deploy on merge, dev only verifies), so the harness runs after CI succeeds on main (stage has the merge), every morning at 08:00 IST, by hand against any URL, and on pull requests that change the harness. The plan said "on PRs touching apps/web-console-next"; that waits for preview deploys.
2. **NV-2's journeys stop before Save.** They run after every merge against stage and must not fill the test account with bills, logs and claims. They measure launching, switching, opening the amount sheet, typing a bill and opening a dish.
3. **NV-2 lives in `tests/phone`, outside the pnpm workspace,** with its own npm lockfile. In the workspace, `@playwright/test` re-keys Next's peer resolution in every app's lock entry. The contract's `affects` gained `tests/phone/**` and `pnpm-workspace.yaml`.
4. **The iPhone runs unthrottled.** Playwright can slow only Chromium (CPU and network over CDP), so the Pixel is the mid-phone number and the iPhone is WebKit's engine on a fast machine.
5. **Signed out until the owner adds `PHONE_TOKEN`** (risk 1): without the stage test account's token only the /login launch runs; the four signed-in journeys skip and say why.

6. **NV-3's readout is `apps/web-console-next/docs/vitals.md`,** beside the component's other docs, not a root `docs/` (Cookpool has none).
7. **NV-3's baseline row waits for data.** The endpoint and the datasets go live with this merge on stage; the Baseline column is filled once stage has a week of phones (and needs an Analytics Read token to query, docs/vitals.md). Until then NV-2's harness numbers are the only ones.
8. **NV-3 adds `tab-switch` with a 300 ms budget** to the design's table; the design named the mark but no number.

9. **NV-7 came before NV2,** at the owner's request (2026-11-26: "the drawers should drag down to close; now I have to touch elsewhere"). The plan's order (NV2 before NV3) was so motion is judged on a fast app; NV-7 reuses PW-7's gesture rules, so it doesn't depend on NV2.
10. **NV-7 has no detents yet** (half / full for the tall panels): a drag closes or springs back. Detents wait for a panel that needs them.
11. **NV-7's frame budget is checked by NV-2's harness only once it has a session** (`PHONE_TOKEN`); until then the behaviour is covered by `canvas-drag-close.test.ts` (synthetic touches).

12. **NV-4 also warms the tabs** (the owner, 2026-11-26: "load everything at the splash so there are no flickers"). Holding the splash until every page loaded would make every launch slower, so instead: the saved copy paints the first screen, and once it is up and the phone is idle, the four tabs' first reads are fetched three at a time (`warm-tabs.ts`, using the tabs' own loaders, now exported beside each hook). Left out: reads keyed by another read's answer, the time-of-day usuals, anything about sign-in.
13. **NV-4 saves an allow-list, not everything:** only the kitchen's and Money's own keys (`SAVE` in `lib/saved-data.ts`), never searches, link codes, blocks or follow requests, sign-in, push, assistants, admin, billing or secrets. Per account by a hash of the token; dropped for another build, after a week, over 3 MB, and on sign-out.
14. **NV-4 has no "Updating" line** for data over a day old: the refresh is quick and quiet, and a line would be the kind of banner the canvas removed. The pages wait at most 400 ms for the saved copy.

15. **NV-5 cuts You by 21% (444 → 350 kB), short of its −25%; Home −3%, Kitchen −4%, Money +1%.** Each tab now downloads only its own frame's screens (today's Home, Kitchen and You are chunks prod fetches as the page runs), and what only some moments need loads then: the cooking bar's body, today's + Add sheet and sidebar, the badge's to-do count, the desktop pane's screens, the tab warm-up, the admin ⌘K palette (out of every page into the admin layout). But most of Home, Kitchen and Money is the kitchen layout's shared chunk (the SDK client, the data hooks, the canvas kit, gestures and transitions) that every tab really uses at launch; cutting a quarter of it is NV-17's, with a module-level report first. Money's +1% is `next/dynamic`'s loader now in the shared chunk, with nothing of Money's own to shed. Of the first done-when line: Polar checkout and the form libraries (react-hook-form, zod) were already only on admin console pages, never a Cookpool tab; ⌘K's `cmdk` now is too; receipt scan and recipe photo still load with their screens (they are small, and part of NV-17's report).
16. **NV-5's budget runs in the build, not a separate CI job:** `next build && node scripts/bundle-budget.mjs && …` prints the four tabs' gzip first-load and fails the build (so CI's verify) above `bundle-budget.json`'s ceilings, set about 2% over NV-5's result. Measured from `.next/app-build-manifest.json` with gzip level 9, so its kB are not Next's "First Load JS" figures (which run a few kB higher); the baseline is main before NV-5 measured the same way.
17. **NV-5 fixed a lint error #283 left on main** (`canvas-group.ts`'s unused `FoodIconName` import): CI does not lint web-console-next, which is how it merged.

18. **NV-17 found why every tab carried the kitchen's engines, and cut the shared part from 235 to 194 kB** (`apps/web-console-next/docs/bundle-report.md`, regenerated by `scripts/bundle-report.mjs` from a `NV17_MAPS=1` build: each shipped byte given back to its source module through the source maps, scaled to gzip). Each engine was there for one small name: the cooking session's address (`SESSION_PATH`, in every Link's transitions), three storage keys (signing out cleared the pantry device and long prep through their whole modules), a name-cleaning function (`you.ts` → the sign-in flow), the dish page's address, an item reference parser (`back.ts` → the pantry's formatting), the receipt scan's address and the recipe read query. Those names now live alone (`cook-session-path.ts`, `pantry-device-keys.ts`, `long-prep-key.ts`, `display-name.ts`, `first-run-name.ts`, `dish-path.ts`, `item-ref.ts`, `receipt-scan-href.ts`; `recipeReadQuery` moved into `recipes.ts`), their old modules re-export them, and Home's Resume strip took the cooking bar's light check.
19. **NV-17 does not reach −25% on Home (−5%) or Kitchen (−6%); Money is −13%, You −20%.** What remains of Home and Kitchen is their own working code: asks (which really use the cooking session), the pantry data and its write patches, dish claims, the receipt flow behind Scan bill, and 70 kB of Next and React that every page ships. Cutting another 70 kB would mean loading those on first tap, which trades launch weight for a pause at the tap, the opposite of native. So the −25% target was wrong for these two tabs; the ceilings now hold today's numbers (about 2% over: Home 335, Kitchen 333, Money 239, You 360 kB) and NV-6 (stable React and Next) is the next lever on the framework part.

20. **NV-6 runs Next 15.5.29, React 19.2.4 and OpenNext 1.20.16** (from 15.0.3, 19.0.0-rc and 1.0.4), each published at least three weeks before (OpenNext's newest, 1.20.19, came out the day before and was passed over; Next 16 is a major of its own). In the app router the React that runs is Next's own copy, so the Next upgrade is what replaced the release candidate, and with it React's December 2025 server-components fix. Every tab is 4–5 kB lighter for it.
21. **NV-6: OpenNext 1.20 refuses `html_handling: "auto-trailing-slash"` with `run_worker_first`** (a request could reach a page around middleware). Cookpool has no middleware, but pages-as-files relied on that matching (`/home` finding `home.html`), so the assets now match exactly and `_redirects` names each page's file (`/home /home.html 200`, one rule per page, exact pages before dynamic ones). Checked with `wrangler dev`: every tab, `/pantry/new`, a dish, a group, a person, `/sw.js` and the manifest answer 200, an unknown path 404.
22. **NV-6 also moved Spliteco and Tripeco's React types to stable** (their `package.json` only; their React and Next are unchanged). pnpm hoists one `@types/react`, and their RC alias was the one Next's own type files found, so the app saw two incompatible React types. Their suites pass (205, 320, 22). Upgrading those two apps' Next is theirs to do.

23. **NV-18 adds a native Android app, which design.md turned down** ("Stay a web app"), at the owner's request (2026-12-24). The website stays as it is and nothing in it or the Workers changes. The app is in `apps/native`, has no `component.yaml`, and so is not built or deployed by CI.
24. **NV-18's balances cover the kitchen's whole SplitEco group,** where its design said CookPool's own bills only: a total of those would never go down after someone pays. The page says what it covers.

## First harness run (2026-11-26, local, signed out, stage)

| Phone | Journey | Painted ms | Longest frame ms | LCP ms |
|---|---|---|---|---|
| iPhone 15 (WebKit) | cold open /login | 1129 | 21 | — |
| Pixel 7 (4× CPU, 4G) | cold open /login | 1124 | 83 | 815 |

CI's first run (ubuntu-24.04, after #271): iPhone 761 ms, longest frame 6 ms; Pixel 1079 ms, longest frame 183 ms (2 of 13 frames dropped), LCP 638 ms.
