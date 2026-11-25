# Epic: cookpool-desktop (DK)

**From 1024px wide, Cookpool stops being a stretched phone. A left rail takes the place of the floating tab bar. A list sits beside the thing you opened, in two panes. Sheets become centred dialogs. Every control gets keyboard and hover care. It covers every screen and is built on the same canvas kit, so phone and desktop stay one design. Below 1024px nothing changes.**

## Status

| Field | Value |
|-------|-------|
| Status | 📝 Planned (2026-11-26), the spec PR (DK-1) only |
| Cluster | **DK** (DK0–DK8, DK-1..DK-12) |
| Owner(s) | `apps/web-console-next` (the frame, `components/canvas/**`, the screens) and its tests |
| Builds on | `cookpool-canvas` (CV): the canvas kit and every screen rebuilt from the boards. CV-17 removed the old sidebar from 900px, so desktop is a phone column today |
| Design | No desktop boards (owner, 2026-11-26: plan from the phone boards). The phone boards in the Claude Design canvas (https://claude.ai/artifact/8Tg59EhFqAGUqqMcfRpqa3) set every piece, word and colour; `design.md` sets the desktop rules |
| Decisions locked | Owner, 2026-11-26: rail + two panes; planned from the phone boards; every screen in the first release |
| Migration | None. No API changes |

## Read order

1. `design.md`: the breakpoints, the rail, two panes, dialogs, and what each screen becomes.
2. `implementation-plan.md`: one section per task, each with its done-when.
3. `risks-and-open-questions.md`.

## Milestones at a glance

| Milestone | Tasks | Done when (you can see) |
|---|---|---|
| DK0 — the spec | DK-1 | this doc set and tasks/DK-1..DK-12 are on main |
| DK1 — the desktop frame | DK-2, DK-3 | at 1024px and wider stage shows a left rail in place of the tab bar, sheets as centred dialogs, and the phone layout below 1024px is unchanged |
| DK2 — two panes | DK-4 | at 1024px and wider a row opens its detail in a right pane beside the list, with the address naming it, and Back/Escape closing it |
| DK3 — Home and Kitchen | DK-5, DK-6 | at 1024px and wider Home lays out in two columns and Kitchen's grid widens with its sheets as dialogs and the tray in the rail |
| DK4 — cooking and dishes | DK-7 | at 1024px and wider the dish page, a posted dish, the recipe page and step by step use two columns |
| DK5 — money | DK-8 | at 1024px and wider Money is People | Groups beside the open person or group, with Settle up and Paid a bill as dialogs |
| DK6 — groups and You | DK-9 | at 1024px and wider a group page and You are list beside detail; You's sheets open in the right pane |
| DK7 — the rest | DK-10, DK-11 | at 1024px and wider Community, Notifications, Stock check and every other page uses the desktop frame with no stretched phone layout |
| DK8 — keyboard and pointer, and done | DK-12 | on desktop every screen works by keyboard (Tab, Enter, Escape) with visible focus and hover, and the status file lists every PR |
