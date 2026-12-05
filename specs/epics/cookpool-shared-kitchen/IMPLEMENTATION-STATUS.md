# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | Done | #309 |
| KS1 | Look and four tabs | KS-2 | Done | #310 |
| KS2 | Pantry | KS-3, KS-4 | KS-4 backend done | #311 |
| KS3 | Add and scan | KS-5 | Not started | |
| KS4 | Cooking | KS-6, KS-7 | Not started | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | In review | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
2. **Settling opens SplitEco or UPI (parity 123) — KS-9.** The prototype's Got it / Pay UPI write a settlement locally and toast "Settled balance on Spliteco". Partner tokens cannot record payments, so Pay UPI opens `upi://pay` to the payee's SplitEco payment handle (or "Settle in SplitEco" when they have none), Got it opens the kitchen's group in SplitEco, and balances refresh from SplitEco. No toast.
3. **Balances are SplitEco's (parity 137) — KS-9.** The prototype computes pairwise nets from its local expenses and settlements. The tab shows SplitEco's group balances from where you stand (its suggested transfers, INR), with a row for every other group member; activity is Cookpool-made expenses read back from SplitEco, dated by the expense's date (Today / Yesterday / "3 Dec").
