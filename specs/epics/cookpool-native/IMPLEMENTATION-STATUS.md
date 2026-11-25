# cookpool-native — implementation status

| Milestone | State | PRs |
|---|---|---|
| NV0 — the spec | ✅ done | NV-1 (#268) |
| NV1 — measured on a phone | 🟡 in progress | NV-2 (this PR): the phone harness |
| NV2 — instant | ⏳ planned | |
| NV3 — follows the finger | ⏳ planned | |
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
| Tab-route JS (gzip) | baseline −25% | | | | |

## Departures from design.md

1. **NV-2 drives the deployed app, not a pull request's build.** A pull request deploys nothing here (stage and prod deploy on merge, dev only verifies), so the harness runs after CI succeeds on main (stage has the merge), every morning at 08:00 IST, by hand against any URL, and on pull requests that change the harness. The plan said "on PRs touching apps/web-console-next"; that waits for preview deploys.
2. **NV-2's journeys stop before Save.** They run after every merge against stage and must not fill the test account with bills, logs and claims. They measure launching, switching, opening the amount sheet, typing a bill and opening a dish.
3. **NV-2 lives in `tests/phone`, outside the pnpm workspace,** with its own npm lockfile. In the workspace, `@playwright/test` re-keys Next's peer resolution in every app's lock entry. The contract's `affects` gained `tests/phone/**` and `pnpm-workspace.yaml`.
4. **The iPhone runs unthrottled.** Playwright can slow only Chromium (CPU and network over CDP), so the Pixel is the mid-phone number and the iPhone is WebKit's engine on a fast machine.
5. **Signed out until the owner adds `PHONE_TOKEN`** (risk 1): without the stage test account's token only the /login launch runs; the four signed-in journeys skip and say why.

## First harness run (2026-11-26, local, signed out, stage)

| Phone | Journey | Painted ms | Longest frame ms | LCP ms |
|---|---|---|---|---|
| iPhone 15 (WebKit) | cold open /login | 1129 | 21 | — |
| Pixel 7 (4× CPU, 4G) | cold open /login | 1124 | 83 | 815 |
