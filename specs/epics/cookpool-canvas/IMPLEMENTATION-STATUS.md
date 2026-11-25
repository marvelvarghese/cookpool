# cookpool-canvas — implementation status

| Milestone | State | PRs |
|---|---|---|
| CV0 — the spec | ✅ done | CV-1 (#238) |
| CV1 — the canvas kit and a quiet frame | ✅ done | CV-2 (#239), CV-3 |
| CV2 — Home | ✅ done | CV-4 (#241) |
| CV3 — Kitchen | ✅ done | CV-5 (#242), CV-6 |
| CV4 — cooking and dishes | 🟡 in progress | CV-7 (#244), CV-8 |
| CV5 — money | ⬜ |  |
| CV6 — groups and You | ⬜ |  |
| CV7 — community, stock check, notifications | ⬜ |  |
| CV8 — one UI, then prod | ⬜ |  |

## Departures from design.md

1. **CV-2: the kit's motion is in `components/canvas/canvas.css`, imported by the kitchen layout**, not by the kit module, so tests can render the pieces without a CSS loader. Reduced motion uses the app's global rule.
2. **CV-3 keeps the floating tab bar's own component** (`tab-bar.tsx` FloatingTabBar, TM-4). It already matches the Main board (66px, radius 24, + a rounded square) and carries the slide-between-tabs gesture the kit's presentational bar lacks. The kit's `CanvasTabBar` was corrected to the board instead. The + menu keeps its line icons on tints, as the board draws them.
3. **CV-3 leaves the cooking session's bar** above the tab bar: the board draws it there, so it is not an overlap.
4. **CV-4: Home has no greeting.** CV-4's contract named "Greeting and Kitchen ▾", but the board draws no greeting, so the board wins. The four actions are the board's: Scan bill, Cook, Groceries, Split. Log use is no longer on Home; it is Kitchen's, where you pick what you used. Home is one column at every width, as the board, where it used to be two columns from 900px. The cooking session's Resume strip stays, under the actions; it shows only while a session is open.
5. **CV-4: the canvas's 800 weight** comes from the kit (`CV_HEADING`), not inline, in files that keep the pre-canvas "weights 400–500" test (`inbox-needs-ui.tsx`). That rule now covers only their pre-canvas markup.
6. **CV-5: Kitchen keeps what the board has no place for, below the tiles or in the search.** Say what you used stays as the ✦ inside the search (with AI on); one pantry's Always have, Finished this week and Your groups cooked stay under the tiles. The basket still opens the shopping list page: the board's To buy sheet is CV-6's, as are the tray and its "Showing n picked" pill.
7. **CV-5: Cook from names your own pantry "Mine"** and a group by its name with "n people" (from its split), "A group" when that is unknown, as the board's rows; its rows are the kit's radio rows with the board's 42px food tile. The tile's amount no longer carries "· Flat 4B": on All the pantry is its own 11px line, as the board draws it.
8. **CV-5: no match reads "Nothing like that in the kitchen"** (the board's line), in place of "Nothing called “x”".
9. **CV-6: the tray's Cook carries the picks into a cooking session** (the board's cook morph is CV4's): the picks become the session's lines at their picked amounts, added to a session already open, and the tray clears. "n picked" shows only the picks under a "Showing n picked ✕" pill.
10. **CV-6: To buy keeps the list page for amounts and Take off the list.** The board's sheet has no place to change a line's amount or remove a hand line, so a quiet "Amounts and the full list" link under the button opens `/pantry/list`. "Add what we need…" sits on top of the sheet (the board adds from the cook list's "+ yogurt"). With more than one pantry, each line's why names its pantry ("You · Flat 4B"), since the board draws one flat list. "Got n · add prices" opens Groceries/Bought (the list run) with the ticked lines.
11. **CV-6: the cook list drops Explore, From a photo and Community** from Kitchen's sheet; the Cook tab (`/cook`) keeps them. "+ yogurt" puts the missing thing on your own To buy. A recipe's tile is its food icon, as the board, not its initial.
12. **CV-6: the kit gains `CanvasPanel`**, the board's tall kitchen sheet (cream, radius 30, title 20/800 with a round close, a body that scrolls, the board's height share). The amount sheet is the kit's `cv-sheet` at the board's radius 30. Screenshots beside the boards were not taken (no signed-in preview here).
13. **CV-7: the dish page is the cooking session's page** (`/cook/session`), not a morph over Kitchen: the tray's Cook (CV-6), a recipe's Start and Cook with it (`/cook?item=`, which in the new frame now puts the item in the session) all land on it. Prod keeps the old dish maker at `/cook`.
14. **CV-7: How to split is inline radio rows**, as the board draws it (only Share with and Who ate open sheets); Who ate how much shows only for Split now, and Let them claim posts with no shares.
15. **CV-7: the lines have no tick.** The board draws a stepper per line, so every line goes in (a missing line, or one waiting on an ask, never does). The ask (PN-9) shows under its line.
16. **CV-7: Cook again is up to three dishes cooked before**, narrowed by the typed name, on a blank dish only: a recipe's session is already its recipe.
17. **CV-7: "+ From pantry" opens Kitchen**, as the board does: the tray's Cook adds to the open session. The board has no place for searching every pantry or "Bought it just now?", so a quiet line under the list opens today's item picker sheet. Steps and Discard stay under the rows.
18. **CV-7: Save recipe shows only where saving makes sense** (`finishSaveSwitch`): it is hidden on your own recipe with today's amounts unchanged. Posting lands on Cooked! (CM-9), not the board's toast and dish page; that is CV-8's.
19. **CV-7: Served by and Makes go with the dish**: the cook write sends `servingWord` (TM-10), and Makes is the dish's size, never less than Who ate gives out. Screenshots beside the board were not taken (no signed-in preview here).
20. **CV-8: posting lands on the posted dish's page** (`/dishes/…`), with the board's toast ("Kheer posted to Flat 4B · recipe saved", "Kheer cooked") and its Undo. Cooked! stays for the guided cook's Finish and `?cooked=1`; its Post to Community and Split with a group are under the dish page's rows.
21. **CV-8: the dish page is a page, not a morph**, as CV-7's: the board's header, bar, How much did you have, rows and Leftovers, and the one button held at the bottom. What the board has no place for stays under the rows: Details (the money), Save as recipe, Post / Split / See your post, and "Open the leftovers" for the cook once it is final.
22. **CV-8: the "…" menu sits beside the status pill**: the cook's Cancel dish and Correct it, an owner's or admin's Set portions, Finalize for the cook and Correct it. Set portions and Correct it put −/+ on the rows, and the bar's two buttons (Cancel, Save portions / Post correction; the cook's draft has Save for later and Finalize).
23. **CV-8: counting someone else in** (SM-7, anyone steps anyone's portion) is a quiet "Count someone else in" under the rows: it shows the whole group, each row with −/+. The board shows only who had some.
24. **CV-8: a finalized dish's button** is the board's "Finalized · in Money" for the cook (it opens the group's Money) and Settle up for a member, which the board does not draw. A member's Done goes Back; the claim itself saves as it is stepped, with its own Undo toast. Screenshots beside the board were not taken (no signed-in preview here).
