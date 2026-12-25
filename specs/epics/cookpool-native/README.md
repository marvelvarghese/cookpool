# Epic: cookpool-native (NV)

**An installed Cookpool should be indistinguishable from a native app in the hand. Most of the plumbing already exists (manifest, service worker, View Transitions, edge swipe, pull to refresh, push, passkeys); what is missing is proof and the last mile: nobody measures the app on a phone, a cold launch shows skeletons, the canvas sheets can't be dragged away, taps have no feedback on iOS, writes fail without a network, and the OS can't share into it. This epic measures first, then closes each gap against a number.**

## Status

| Field | Value |
|-------|-------|
| Status | 📝 Planned (2026-11-26), the spec PR (NV-1) only |
| Cluster | **NV** (NV0–NV7, NV-1..NV-16) |
| Owner(s) | `apps/web-console-next` (frame, canvas kit, service worker, manifest), `packages/spliteco-ui` (motion tokens, Money), `apps/kitchen-worker` + `apps/spliteco-worker` (idempotent writes, NV-12 only), CI (`.github/workflows/ci.yml`, NV-2) |
| Builds on | `cookpool-canvas` (CV): the kit, `useLayerBack`, #263/#264's scroll and flicker fixes. NV works in the new frame; prod gets it when CV-18 switches prod |
| Design | No new boards: the canvas stays the look. NV changes how it moves, loads and behaves |
| Decisions needed | Test account for the phone harness; VAPID secret for push; pinch-zoom (see risks) |
| Migration | None |

## Read order

1. `design.md` — the budgets, the decisions and the alternatives turned down
2. `implementation-plan.md` — what each task lands and its done-when
3. `risks-and-open-questions.md`
4. `IMPLEMENTATION-STATUS.md` — as built, and the budgets table

## Milestones at a glance

| Milestone | What lands | Done when (you can see) |
|---|---|---|
| NV0 — the spec | NV-1 | this doc set and tasks/NV-1..NV-16 are on main |
| NV1 — measured on a phone | NV-2, NV-3 | a CI job drives stage on an emulated iPhone and Pixel through five journeys; per-route p75 LCP/INP/CLS from real phones |
| NV2 — instant | NV-4, NV-5, NV-6, NV-17 | warm launch paints last-known data, no skeleton; JS budget met; stable React/Next |
| NV3 — follows the finger | NV-7, NV-8, NV-9 | sheets drag to close; every tap has a press state; the keyboard never hides a field or Save |
| NV4 — you can feel it | NV-10 | haptics on Android and iOS 18+, a switch in You |
| NV5 — works with no network | NV-11, NV-12, NV-13 | every tab opens offline; writes queue and sync; no reload mid-task |
| NV6 — part of the phone | NV-14, NV-15 | share a receipt into bill scan; icon shortcuts; push with actions |
| NV7 — the phone pass | NV-16 | budgets table filled from real phones on stage |
| NV8 — a native Android app | NV-18 | the kitchen, cooking, money and community screens run as a Kotlin app on an emulator against a local server |
