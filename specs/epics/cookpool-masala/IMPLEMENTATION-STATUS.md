# cookpool-masala — implementation status

As built, 2026-11-23. Every screen lives in the **new frame** (`newFrame()`: every deploy but prod). Prod still shows today's frame; switching prod over is the owner's call and the one step left (see "Not done").

| Milestone | State | PRs | Notes |
|---|---|---|---|
| TM0 — the spec | ✅ | #218 (TM-1) | Owner's calls folded in before merge: bills start on Equally, settle on trust, rename/remove/delete groups, Simplify debts. |
| TM1 — the look and the frame | ✅ | #219 (TM-2), #220 (TM-3), #221 (TM-4) | Tamarind tokens (light, both dark copies, the Money look); food icons; four-tab floating bar with the + menu. |
| TM2 — the Kitchen grid | ✅ | #222 (TM-5), #223 (TM-6) | Grid, search, Cook from switcher, cook strip; amount sheet, chip, dark tray. |
| TM3 — cooking | ✅ | #224 (TM-7), #225 (TM-8) | Cook list sheet (the Cook hub in a sheet); dish page layout. |
| TM4 — dishes by any measure | ✅ | #226 (TM-10), #227 (TM-9) | Migration 620 (serving word and step); Served by; Up for grabs on Home and Kitchen; counts and steppers in the dish's measure. |
| TM5 — buying | ✅ | #228 (TM-11), #229 (TM-12) | + → Bought opens the run ("What did you buy?"); Scan the receipt leads. |
| TM6 — money | ✅ | #230 (TM-13), #231 (TM-20), #232 (TM-14) | One-screen bill, five ways; settle on trust in both ledgers; Bank. |
| TM7 — groups and You | ✅ | #233 (TM-19), #234 (TM-15), #235 (TM-16) | Rename and delete (worker, policy, edge, SDK); group settings; You header and cooking card. |
| TM8 — Home, old screens out | 🟡 | #236 (TM-17), this PR (TM-18) | Home's food-icon quick actions. The old frame stays for prod (below). |

## Departures from design.md

1. **To buy stays a page, not a sheet (TM-7).** The basket opens `/pantry/list`, which already ticks, says why a line is there and starts the shopping run; a sheet would have duplicated it.
2. **Save recipe stays in the session's Finish sheet (TM-8),** where Cookpool saves recipes today, not in the dish page's header.
3. **The tray's Cook opens `/cook` without the picks (TM-6/TM-8).** Cooking straight from the picked items is not wired yet; the dish page's "Add from any pantry" picks them again.
4. **`/cook` is still a page and a tab root (TM-4),** reached from the + menu and links, besides the cook list sheet in Kitchen.
5. **Bought is the run (TM-11).** "How to split" is each line's destination (a group's Always have split equally, its pantry by use, or Mine), not a separate control.
6. **The bill page keeps weights 400/500 (TM-13),** as the repo's rule for that page asks, so its labels are medium, not bold.
7. **Recording someone else's payment is anyone's (TM-14, TM-20),** in Cookpool's ledger too (its owner/admin-only rule was removed), as the owner decided.
8. **Delete group is a soft delete gated in the app (TM-19, TM-15):** the worker marks the group deleted and ends every membership; the app offers Delete only when every balance is zero. The worker itself does not check balances.
9. **Ask-before-use rows show no "asked" state on the grid (TM-5);** they open the item, where it shows.

## Not done

- **Prod still shows today's frame.** TM-18's "no route renders an old screen" needs `newFrame()` on in prod and the old frame's screens deleted. That is a product switch for the owner, not a refactor; nothing here turns it on.
- **Not seen in a browser.** Every PR was checked by tests, typecheck and lint only: the kitchen needs a signed-in session the agent does not have. Stage is where it gets looked at.
