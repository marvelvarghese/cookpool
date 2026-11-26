# cookpool-native — implementation status

| Milestone | State | PRs |
|---|---|---|
| NV0 — the spec | ✅ done | NV-1 (#268) |
| NV1 — measured on a phone | ✅ done | NV-2 (#271): the phone harness; NV-3 (this PR): field vitals |
| NV2 — instant | 🟡 in progress | NV-4 (this PR): the app opens with your data and warms the tabs |
| NV3 — follows the finger | 🟡 in progress | NV-7 (#278): canvas sheets, panels and the amount sheet drag down to close |
| NV4 — you can feel it | ⏳ planned | |
| NV5 — works with no network | ⏳ planned | |
| NV6 — part of the phone | ⏳ planned | |
| NV7 — the phone pass | ⏳ planned | |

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
| Tab-route JS (gzip) | baseline −25% | | | | |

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

## First harness run (2026-11-26, local, signed out, stage)

| Phone | Journey | Painted ms | Longest frame ms | LCP ms |
|---|---|---|---|---|
| iPhone 15 (WebKit) | cold open /login | 1129 | 21 | — |
| Pixel 7 (4× CPU, 4G) | cold open /login | 1124 | 83 | 815 |

CI's first run (ubuntu-24.04, after #271): iPhone 761 ms, longest frame 6 ms; Pixel 1079 ms, longest frame 183 ms (2 of 13 frames dropped), LCP 638 ms.
