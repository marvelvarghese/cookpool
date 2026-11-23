# Epic: cookpool-masala (TM)

**Cookpool is redrawn as one calm, food-first app. Every item has a drawn food icon on a soft tile, cards are white with no borders, and colour is used only for amounts and actions (the Tamarind palette). Screens grow out of what you tap: the + becomes the bill, a row becomes its page, the picked tray becomes the dish. The redesign keeps every feature Cookpool has today. It adds four things on top: dishes served in any measure and claimed in any amount, a one-screen bill with five ways to split, Splitwise-style settle up, and receipt scan feeding the pantry.**

## Status

| Field | Value |
|-------|-------|
| Status | 🟡 Built in the new frame (2026-11-23): TM0–TM7 done, TM8 waiting on the owner's call to switch prod — see [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md) |
| Cluster | **TM** (TM0–TM8, TM-1..TM-18) |
| Owner(s) | `apps/web-console-next` (every screen), `packages/spliteco-ui` (look tokens, motion, the money pages it already owns), `apps/kitchen-worker` + `packages/contracts` + `packages/db` (the serving measure, TM-10), and their tests |
| Builds on | `money-native` (MY: look tokens with a `theme` prop, motion tokens, the expanding button, the settle box), `cookpool-kitchen-calm` (measures, Paid by), `cookpool-spliteco` (ledger and balances) |
| Design | Claude Design canvas **Cookpool Calm Redesign**: https://claude.ai/artifact/8Tg59EhFqAGUqqMcfRpqa3 — the Play board (whole app), Shared pieces, Feature map |
| Decisions locked | Fourteen, from the owner's rounds of 2026-11-22/23 — see [design.md](design.md) |
| Migration | One: `620_kitchen_dish_serving` (TM-10). Plus group rename and delete in the membership worker (TM-19), with no migration if `deleted_at` already exists, otherwise `630_org_soft_delete` |
| Open | None. The owner settled all three on 2026-11-23; see [risks](risks-and-open-questions.md). |

## Read in this order

[design.md](design.md) → [implementation-plan.md](implementation-plan.md) → [risks-and-open-questions.md](risks-and-open-questions.md) → [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md). The declaration is [epic.yaml](epic.yaml); contracts are `tasks/TM-n.TaskContract.yaml`.

## Milestones at a glance

| Milestone | What lands | Done when (you can see) |
|---|---|---|
| TM0 — the spec | this doc set and the contracts (TM-1) | merged |
| TM1 — the look and the frame | Tamarind tokens (TM-2), food icons (TM-3), floating tab bar and + menu (TM-4) | every tab wears the look on stage |
| TM2 — the Kitchen grid | grid, search, Cook from (TM-5); amount sheet, chip, tray (TM-6) | pick, chip, Log on stage |
| TM3 — cooking | cook list and To buy sheet (TM-7); dish page and save recipe (TM-8) | a dish is posted and saved |
| TM4 — dishes by any measure | serving measure in the worker (TM-10); Up for grabs and claiming (TM-9) | claimed in bowls, pieces, grams |
| TM5 — buying | Bought screen (TM-11); receipt scan (TM-12) | a receipt lands in a pantry |
| TM6 — money | one-screen bill, five splits (TM-13); settle up (TM-14) | each split saves; a partial payment settles |
| TM7 — groups and You | rename and delete in the worker (TM-19); groups (TM-15); You (TM-16) | create, join, roles, rename, remove, delete, simplify, leave; profile edits |
| TM8 — Home, old screens out | Home (TM-17); close-out (TM-18) | the old frame is gone |
