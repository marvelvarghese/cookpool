# cookpool-canvas — implementation status

| Milestone | State | PRs |
|---|---|---|
| CV0 — the spec | ✅ done | CV-1 (#238) |
| CV1 — the canvas kit and a quiet frame | ✅ done | CV-2 (#239), CV-3 |
| CV2 — Home | ✅ done | CV-4 (#241) |
| CV3 — Kitchen | 🟡 in progress | CV-5 |
| CV4 — cooking and dishes | ⬜ |  |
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
