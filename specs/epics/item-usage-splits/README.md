# Epic: item-usage-splits (IU)

**Splits that come from using a pantry item should show what was used — the item, how much, who paid and who shared it — everywhere money appears in Cookpool, and anyone who may use the item should be able to edit that usage (the amount and equal or uneven shares) so pantry stock, cost and every balance stay in sync through one append-only write.**

## Status

| Field | Value |
|-------|-------|
| Status | In progress (IU1 in flight) |
| Epic | `item-usage-splits` (`EP-18`, `epc_HEYX8WP2`) |
| Cluster | **IU** (IU1–IU3) |
| Owner(s) | **Storage:** `packages/db` (migration `630_kitchen_move_edits`, `editUse`). **Wire:** `packages/contracts`, `packages/sdk`. **API:** `apps/kitchen-worker` (`PATCH …/moves/{mov}`, enriched Activity/Person reads), `apps/spliteco-worker` (enriched item-usage details on group/friend reads). **Console:** `apps/web-console-next` (uneven shares in `UseSheet`, reusable `EditUseSheet`, Item History, Group Activity, Person Why, Money Group & Person views). |
| Builds on | `cookpool-kitchen` (CP-7, CP-10, CP-11), `cookpool-pantry` (PN-4, PN-7, PN-8), `cookpool-spliteco` (SE-2, SE-3), `cookpool-canvas` (CV-1..CV-17). |
| Decisions locked | (1) **All Cookpool surfaces:** Item History, Group Activity, Person Why, and Money's Group & Person views (standalone `apps/spliteco-web` out of scope). (2) **Equal + uneven shares:** total amount/unit (or custom measure) + consumers, Equal by default with optional per-person share weights. (3) **Group trust permissions:** any non-viewer member (`kitchen.item.use`) may edit a group use, except on `askFirst` items when the editor `mustAsk` (`403 ask_first`). (4) **Append-only edits:** every edit is one D1 batch that reverses the old move (and its transaction, if any) and writes a new `use` move (`revises`) and transaction (`revises`). |

## Read order

1. `design.md` — data model, API contracts, UI flows, and rejected alternatives
2. `implementation-plan.md` — milestone ladder and observable done-when criteria
3. `risks-and-open-questions.md` — risks and mitigations
4. `IMPLEMENTATION-STATUS.md` — as-built status per milestone

## Milestones at a glance

| Milestone | Task | What it lands | Done when |
|---|---|---|---|
| IU1 — Edit item usage & shares | `IU-1` | Migration `630`, `PATCH …/moves/{mov}`, uneven shares in `UseSheet`, reusable `EditUseSheet` in Item History | A user can log uneven shares from `UseSheet` and edit any live `use` move's amount, consumers, and shares from Item History with stock and balances updating atomically |
| IU2 — Item splits on Group & Person | `IU-2` | Structured `itemUsage` details on `KitchenTxn` and `PersonLine`; marked usage rows on `/groups/[slug]` Activity and `/people/[id]` Why with inline `EditUseSheet` | Usage rows on Group Activity and Person Why show food icon, item name, amount used, buyer and sharers, and open `EditUseSheet` on tap |
| IU3 — Splits on Money Group & Person | `IU-3` | Structured `itemUsage` details on `SplitecoExpenseSummary`; item-marked splits list on Money's Group and Person views (`CanvasMoney`) with lazy-loaded `EditUseSheet` | Money's Group and Person views list item-usage splits with item details and edit them inline, refreshing balances immediately while staying under `/money`'s `239 kB` JS budget |
