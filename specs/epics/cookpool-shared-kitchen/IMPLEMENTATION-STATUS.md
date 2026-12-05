# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | Done | #309 |
| KS1 | Look and four tabs | KS-2 | Done | #310 |
| KS2 | Pantry | KS-3, KS-4 | KS-4 merged; KS-3 in review | #311, KS-3 PR |
| KS3 | Add and scan | KS-5 | Not started | |
| KS4 | Cooking | KS-6, KS-7 | Not started | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.

2. **The pantry list scrolls with the page (parity 30) — KS-3.** The prototype's white list sheet scrolls inside a fixed phone frame; with no frame (departure 1) the rounded list panel grows with its rows and the page scrolls, so pull-to-refresh and the desktop layout keep working.
