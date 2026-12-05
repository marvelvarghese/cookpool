# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | In review | |
| KS1 | Look and four tabs | KS-2 | In review | |
| KS2 | Pantry | KS-3, KS-4 | Not started | |
| KS3 | Add and scan | KS-5 | Not started | |
| KS4 | Cooking | KS-6, KS-7 | Not started | |
| KS5 | Shopping | KS-8 | Built | /shop on the list (device ticks, `useNeedActions.add`) and the list run (`useListRunSave`) |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
2. **Shop "+ Item" adds to the list (parity 114) — KS-8.** The prototype opens the catalogue add and stocks the pantry; Shop's + Item adds a line to the active kitchen's shopping list (a name sheet), as design.md's "Prototype bugs not copied" says.
3. **Shop reasons and empty state (parity 117) — KS-8.** The list has no fill percent or recipe source, so reasons are "Running low" / "Out of stock" for Always-have staples and "Added by {who}" for hand lines; hand lines have no last price and show "—". An empty list says "Nothing to buy". Ticks are this device's (the list's existing `cookpool.shopping.got`), shared with /pantry/list and the run.
4. **Bought & Stock is the list run (parity 116) — KS-8.** It saves the ticked rows through the existing run (one purchase that goes to SplitEco as SX-6 built, each staple's Bought, the lines cleared) at their last price and amount, with the run's Undo toast "Stocked {n} items into {kitchen}". A group staple with no last price can't be split equally, so the run's problem ("… needs a price") shows as a toast instead; price it on /pantry/run.
