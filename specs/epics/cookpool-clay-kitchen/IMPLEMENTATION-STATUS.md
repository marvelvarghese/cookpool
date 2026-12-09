# Implementation Status — Cookpool Clay Kitchen (CK)

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| CK0 | Spec | `CK-1` | Done | #328 |
| CK1 | Mud & Clay theme, motion, 5-tab bar & Shop move | `CK-2` | Done | #329 |
| CK2 | Pantry group selector & swipe-to-measure | `CK-3` | Done | #330 |
| CK3 | Camera-first Add page & 3-snap batch drawer | `CK-4` | Done | #331 |
| CK4 | Activity tab with filters, swipe-delete & infinite scroll | `CK-5` | Done | #332 |
| CK4 | Font wiring, Activity merge & live camera viewfinder | `CK-6` | Done | #333 |
| CK4 | Add qty/price editing, Kerala & Indian recipe catalogue with photos, zoomed UI, Cookpool-only SplitEco & Kitchen tab | `CK-7` | Done | #334 |
| CK4 | Add page Kitchen switcher header & Gallery pill | `CK-8` | Done | #335 |
| CK4 | Editorial UI inspirations on Cook & Kitchen headers | `CK-9` | Done | #336 |
| CK4 | Recipe thumbnail persistent cache & live swipe-to-use price | `CK-10` | Done | #337 |
| CK4 | Compact top header spacing across Cook & all tabs | `CK-11` | In review | this PR |

## Departures

1. **No phone frame or local demo seed data.** Like `cookpool-shared-kitchen`, the production app fills the viewport on mobile (and uses the desktop top bar + rail from `md` up) and reads real kitchen data from `kitchen-worker` and SplitEco rather than `localStorage` seed data.
2. **Camera capture uses real AI receipt/item OCR.** Tapping the viewfinder or the morphed center `Capture` button opens the device camera (with a gallery picker fallback) and parses photos via `useReadReceipt`, merging detected items directly into the ticked Hevy-style batch table.
3. **Activity delete uses server transaction reversal.** Swiping left or tapping `Delete Selected` calls `client.kitchen.reverseTxn` and refreshes both the ledger and pantry stock.
