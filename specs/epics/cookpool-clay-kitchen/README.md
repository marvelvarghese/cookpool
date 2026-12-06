# Cookpool Clay Kitchen (CK)

**Cookpool adopts the Warm Earthy Mud & Clay visual system, spring motion, 5-slot bottom navigation with a context-aware center Add/Capture button, Swiggy-style Kitchen Group Selector and swipe-to-measure on Pantry, Camera-first Add page with a 3-snap swipeable batch drawer, and a dedicated Activity tab with filters, multi-select, swipe-to-delete, and infinite scroll — sourced from `cookpool_spliteco_shared_kitchen_auto_split-2.html`.**

## Status

| Field | Value |
|---|---|
| Epic | `EP-20` (`epc_ZDW73KMF`, slug `cookpool-clay-kitchen`) |
| Owner | Marvel Varghese |
| State | In progress |
| Health | On track |
| Supersedes look of | `cookpool-shared-kitchen` (KS) |

## Read order

1. [design.md](design.md) — palette, typography, motion, 5-tab bar, Pantry, Camera Add, Activity, and rejected alternatives.
2. [implementation-plan.md](implementation-plan.md) — milestones CK0–CK4 with observable done-when facts and sequencing.
3. [risks-and-open-questions.md](risks-and-open-questions.md) — mitigations and defaults for real-backend parity.
4. [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md) — as-built status per milestone and departures.

## Milestones at a glance

| # | Milestone | Task | Deliverable |
|---|---|---|---|
| CK0 | Spec | `CK-1` | Epic doc set and `CK-1`..`CK-5` task contracts |
| CK1 | Mud & Clay theme, motion, 5-tab bar & Shop move | `CK-2` | Warm Mud & Clay palette (light/dark), spring animations, 5-slot nav (`Cook \| Pantry \| + Add/Capture \| Activity \| SplitEco`), Shop moved to Pantry header |
| CK2 | Pantry group selector & swipe-to-measure | `CK-3` | Swiggy-style searchable Kitchen Group Selector sheet + cancellable swipe-right-to-measure & auto-split on Pantry rows |
| CK3 | Camera-first Add page & 3-snap batch drawer | `CK-4` | `/add` with wide live camera viewfinder, Receipt/Item toggle, center nav Capture morph, 3-snap drawer (`full`/`rest`/`cam-max`), Hevy-style inline Qty/Price/Tick rows, Measurement & Details modal, batch commit |
| CK4 | Activity tab with filters, swipe-delete & infinite scroll | `CK-5` | `/activity` tab with search, Filter modal (Type/Person/Date), date groups, multi-select delete, cancellable swipe-left-to-delete, infinite scroll pagination |
