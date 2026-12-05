# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | Done | #309 |
| KS1 | Look and four tabs | KS-2 | Done | #310 |
| KS2 | Pantry | KS-3, KS-4 | KS-4 backend done | #311 |
| KS3 | Add and scan | KS-5 | Not started | |
| KS4 | Cooking | KS-6, KS-7 | KS-6 in review | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
2. **No recipe photos, kcal or protein (parity 84, 88, 90) — KS-6.** Recipes carry no photo or nutrition. Cards and the cook page's hero show the gradient with a dish icon; the card footer reads `{n} ingredients · serves {n}` and the hero `{min} min · serves {n}` (scaled) where the prototype showed kcal and protein.
3. **Scaling floors (parity 91, 94) — KS-6.** Scaled amounts round to one decimal with a 0.1 floor, not the prototype's 1 (which turned ½ tsp into 1 at 1x); − and + move at least one whole unit, so a main of 1 can still grow.
4. **Est cost from pantry prices only (parity 90) — KS-6.** Each ticked line costs the average price ÷ total bought of the kitchen's items it would take (any pantry's when the kitchen has none) × its amount. Recipes have no `estPrice`, so a line no item prices adds ₹0.
5. **Timers live on the cook page (parity 132) — KS-6.** The unreachable Kitchen Timers modal and its +3/5/10/15m quick-adds don't ship; a step's "Start {n}m timer" sets a worker timer (push to a locked phone) and the page lists running timers with mm:ss, Pause/Start and delete. The worker has no pause: Pause cancels the server timer and keeps what is left on the page.
