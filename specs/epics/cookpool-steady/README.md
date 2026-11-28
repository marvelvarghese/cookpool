# Epic: cookpool-steady (SF)

**The top of each tab stays put, only the content scrolls, Home and Kitchen share one header so switching between them feels fluid, and every screen fits more on a phone.**

## Status

| Field | Value |
|-------|-------|
| Status | 🟡 In progress (2026-11-28) |
| Cluster | **SF** (SF0–SF2, SF-1..SF-3) |
| Owner(s) | `apps/web-console-next` (frame, shared header, all new-frame screens), `packages/spliteco-ui` (`density="compact"` option and sticky header/switch support), and their tests in `tests/web-console-next` and `tests/spliteco-ui`. No worker, route or migration changes. |
| Builds on | `cookpool-masala` (TM: Tamarind palette, four-tab floating bar, Kitchen grid, Home, You), `money-native` (MY: `@saas/spliteco-ui` shared Money pages), `cookpool-recipes` (RC-11 view transitions), `cookpool-app` (PW-7 gestures). |
| Decisions locked | (1) **`<main>` is the scroller** inside an `h-dvh` flex-col frame. (2) **One shared `TabHeader`** owned by the layout for Home, Kitchen, Money and You, marked `data-vt-keep="tab-header"` so it never jumps across tabs. (3) **Money pins its Groups \| People switch** below the header and accepts `density="compact"` without changing Spliteco or Tripeco defaults. (4) **One compact density scale** across every new-frame screen while keeping tap targets ≥ 44 px and field font size ≥ 16 px. |

## Read in this order

[design.md](design.md) → [implementation-plan.md](implementation-plan.md) → [risks-and-open-questions.md](risks-and-open-questions.md) → [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md). Task contracts live in `tasks/SF-1.TaskContract.yaml`..`tasks/SF-3.TaskContract.yaml`.

## Milestones at a glance

| Milestone | What lands | Done when (you can see) |
|---|---|---|
| SF0 — the spec | this doc set and `SF-1..SF-3` contracts (SF-1) | merged |
| SF1 — fixed header, only content scrolls | `h-dvh` frame with `<main>` as the scroller, shared `TabHeader` across Home/Kitchen/Money/You, pinned Money switch and pushed-screen Back headers, gestures and scroll restore moved to `<main>` (SF-2) | scrolling Kitchen, Money, Home, You and pushed screens leaves the header and tab bar fixed; Home ↔ Kitchen has zero header jump |
| SF2 — compact density | one compact scale across Home, Kitchen, Money (`density="compact"`), You and pushed screens (SF-3) | Kitchen shows ≥ 4 tile rows, Home shows quick actions + first 3 Needs-you rows, Money shows net + ≥ 6 group rows on 390×844; all tap targets ≥ 44 px; Spliteco/Tripeco board parity untouched |
