# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | Done | #309 |
| KS1 | Look and four tabs | KS-2 | Done | #310 |
| KS2 | Pantry | KS-3, KS-4 | KS-4 merged; KS-3 in review | #311, #314 |
| KS3 | Add and scan | KS-5 | In review | `components/ks-pantry/`: KsAddItemSheet, KsScanSheet, KsPantrySheets on /pantry (`?sheet=add`, `?sheet=scan[&mode=multi]`) #313 |
| KS4 | Cooking | KS-6, KS-7 | KS-6 merged; KS-7 in review | #316 |
| KS5 | Shopping | KS-8 | Built | /shop on the list (device ticks, `useNeedActions.add`) and the list run (`useListRunSave`) |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | In review | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
2. **Shop "+ Item" adds to the list (parity 114) — KS-8.** The prototype opens the catalogue add and stocks the pantry; Shop's + Item adds a line to the active kitchen's shopping list (a name sheet), as design.md's "Prototype bugs not copied" says.
3. **Shop reasons and empty state (parity 117) — KS-8.** A line's reason is its own `reason` (KS-4, e.g. "Running low in pantry") with its `lastPriceMinor`; Always-have staples say "Running low" / "Out of stock" with their last price; hand lines without a reason say "Added by {who}", and lines with no known price show "—". No fill percent or recipe source exists on the list. An empty list says "Nothing to buy". Ticks are this device's (the list's existing `cookpool.shopping.got`), shared with /pantry/list and the run.
4. **Bought & Stock is the list run (parity 116) — KS-8.** It saves the ticked rows through the existing run (one purchase that goes to SplitEco as SX-6 built, each staple's Bought, the lines cleared) at their last price and amount, with the run's Undo toast "Stocked {n} items into {kitchen}". A group staple with no last price can't be split equally, so the run's problem ("… needs a price") shows as a toast instead; price it on /pantry/run.
5. **The pantry list scrolls with the page (parity 30) — KS-3.** The prototype's white list sheet scrolls inside a fixed phone frame; with no frame (departure 1) the rounded list panel grows with its rows and the page scrolls, so pull-to-refresh and the desktop layout keep working.
6. **Settling opens SplitEco or UPI (parity 123) — KS-9.** The prototype's Got it / Pay UPI write a settlement locally and toast "Settled balance on Spliteco". Partner tokens cannot record payments, so Pay UPI opens `upi://pay` to the payee's SplitEco payment handle (or "Settle in SplitEco" when they have none), Got it opens the kitchen's group in SplitEco, and balances refresh from SplitEco. No toast.
7. **Balances are SplitEco's (parity 137) — KS-9.** The prototype computes pairwise nets from its local expenses and settlements. The tab shows SplitEco's group balances from where you stand (its suggested transfers, INR), with a row for every other group member; activity is Cookpool-made expenses read back from SplitEco, dated by the expense's date (Today / Yesterday / "3 Dec").
8. **No recipe photos, kcal or protein (parity 84, 88, 90) — KS-6.** Recipes carry no photo or nutrition. Cards and the cook page's hero show the gradient with a dish icon; the card footer reads `{n} ingredients · serves {n}` and the hero `{min} min · serves {n}` (scaled) where the prototype showed kcal and protein.
9. **Scaling floors (parity 91, 94) — KS-6.** Scaled amounts round to one decimal with a 0.1 floor, not the prototype's 1 (which turned ½ tsp into 1 at 1x); − and + move at least one whole unit, so a main of 1 can still grow.
10. **Est cost from pantry prices only (parity 90) — KS-6.** Each ticked line costs the average price ÷ total bought of the kitchen's items it would take (any pantry's when the kitchen has none) × its amount. Recipes have no `estPrice`, so a line no item prices adds ₹0.
11. **Timers live on the cook page (parity 132) — KS-6.** The unreachable Kitchen Timers modal and its +3/5/10/15m quick-adds don't ship; a step's "Start {n}m timer" sets a worker timer (push to a locked phone) and the page lists running timers with mm:ss, Pause/Start and delete. The worker has no pause: Pause cancels the server timer and keeps what is left on the page.
12. **Real scans, not the mock (parity 74, 75) — KS-5.** Receipt OCR reads a real photo through SplitEco /scan, so "Receipt Detected · {n} Items" and "Total ₹{x}" show the read's own counts; Multi-Photo's canned "+ Tomatoes/+ Eggs/+ Coffee" become Snap item / Choose photo (each photo read the same way and appended) plus a typed-item fallback.
13. **Post to Pantry opens the dish for claims (parity 101, 113) — KS-7.** A dish in the pantry is the existing claims model: Post to Pantry (`POST /v1/kitchen/me/dishes/{dsh}/post`) turns the cook's draft dish open, so everyone in the kitchen can claim its servings, and whatever is unclaimed at finalize becomes the cook's leftovers item ("In Pantry" once open or once leftovers exist). There is no separate "Cooked" item with a servings count. A dish just for its cook says it already lives in their pantry.
14. **Every split mode is stored as exact paise (parity 106–113) — KS-7.** The sheet sends `{ mode, members }` to `…/shares` (Save Draft) and `…/correct` (Update Split); the worker resolves Equal, Servings and % by largest remainder and keeps Exact, writing each member as an exact share that adds up to the total. Exact and % must add up before Finalize enables ("₹x left" / "x% left"), the fix design.md asks for. The mode itself is not stored: a saved split reopens as Equal when it is even to the paisa, else as Exact. Finalize & Split saves the shares and closes the dish's run, so SplitEco gets one itemized expense after the 10-minute undo window (SX-6); the badge reads Split ✓ at once on this device and for everyone once the run posts. Members are the kitchen's (SplitEco group's) members who can claim — viewers are left out.
