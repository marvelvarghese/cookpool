# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | In review | |
| KS1 | Look and four tabs | KS-2 | In review | |
| KS2 | Pantry | KS-3, KS-4 | Not started | |
| KS3 | Add and scan | KS-5 | Not started | |
| KS4 | Cooking | KS-6, KS-7 | Not started | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
