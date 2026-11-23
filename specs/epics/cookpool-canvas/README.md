# Epic: cookpool-canvas (CV)

**The canvas is the spec. Every Cookpool screen is rebuilt from its board in the Claude Design canvas [Cookpool Calm Redesign](https://claude.ai/artifact/8Tg59EhFqAGUqqMcfRpqa3): same layout, spacing, words, icons and motion. The screens sit on one shared kit of canvas pieces, so a sheet, a row or a stepper looks the same everywhere. As each screen lands, the pre-canvas new-frame screen it replaces is deleted, so no old banner, prompt or card overlaps it. Stage gets it first; prod switches over only when the owner says so.**

## Status

| Field | Value |
|-------|-------|
| Status | 📝 Planned (2026-11-23), the spec PR (CV-1) only |
| Cluster | **CV** (CV0–CV8, CV-1..CV-18) |
| Owner(s) | `apps/web-console-next` (`components/canvas/**`, the screens, the frame), `packages/spliteco-ui` (Money's pages), and their tests |
| Builds on | `cookpool-masala` (TM: Tamarind tokens, food icons, serving measure, settle on trust, rename/delete), whose screens this replaces in the new frame |
| Design | Claude Design canvas: https://claude.ai/artifact/8Tg59EhFqAGUqqMcfRpqa3: Main (the whole app, Play), Shared pieces, Feature map, and the rest-of-Cookpool row (Recipe page, Step by step, Community, Stock check, Notifications) |
| Decisions locked | Owner, 2026-11-23: the UI is exactly the canvas; undesigned screens were designed first; stage first, then prod |
| Migration | None |

## Milestones at a glance

| Milestone | What lands | Done when (you can see) |
|---|---|---|
| CV0 — the spec | CV-1 | this doc set and tasks/CV-1..CV-18 are on main |
| CV1 — the canvas kit and a quiet frame | CV-2, CV-3 | every canvas piece exists once in components/canvas and stage's frame shows no banners or prompts over the page |
| CV2 — Home | CV-4 | stage's Home matches the Main board's Home at 375px, light and dark |
| CV3 — Kitchen | CV-5, CV-6 | stage's Kitchen, amount sheet, tray, cook list and To buy match the boards |
| CV4 — cooking and dishes | CV-7, CV-8, CV-9 | stage's dish page, a dish to claim, the recipe page and step by step match the boards |
| CV5 — money | CV-10, CV-11 | stage's Money, a person, Paid a bill and Settle up match the boards |
| CV6 — groups and You | CV-12, CV-13 | stage's group page and its sheets, and You, match the boards |
| CV7 — community, stock check, notifications | CV-14, CV-15, CV-16 | stage's Community, Stock check and Notifications match the rest-of-Cookpool boards |
| CV8 — one UI, then prod | CV-17, CV-18 | no new-frame route renders a pre-canvas screen; prod shows the canvas once the owner switches it |
