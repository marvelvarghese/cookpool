# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| KS0 | Spec | KS-1 | Done | #309 |
| KS1 | Look and four tabs | KS-2 | Done | #310 |
| KS2 | Pantry | KS-3, KS-4 | KS-4 backend done | #311 |
| KS3 | Add and scan | KS-5 | In review | `components/ks-pantry/`: KsAddItemSheet, KsScanSheet, KsPantrySheets on /pantry (`?sheet=add`, `?sheet=scan[&mode=multi]`) #313 |
| KS4 | Cooking | KS-6, KS-7 | Not started | |
| KS5 | Shopping | KS-8 | Not started | |
| KS6 | SplitEco tab | KS-9 | Not started | |
| KS7 | Settings and parity | KS-10 | Not started | |
| KS8 | Clean-up | KS-11 | Not started | |

## Departures

1. **No phone frame (parity 3, 4) — KS-2.** The prototype draws the app in a 412×844 rounded phone frame on a radial-gradient page. The real app is full-screen on phones (the canvas gradient fills the screen), and on desktop keeps the existing layout (top bar, rail, centre column), so neither the frame nor the page gradient behind it ships.
2. **Tags ride in the note (parity 68) — KS-5.** Items have no tag field; the chosen tag is sent as the start of the note ("Breakfast · for Sunday"), within the 80-character note limit.
3. **Real scans, not the mock (parity 74, 75) — KS-5.** Receipt OCR reads a real photo through SplitEco /scan, so "Receipt Detected · {n} Items" and "Total ₹{x}" show the read's own counts; Multi-Photo's canned "+ Tomatoes/+ Eggs/+ Coffee" become Snap item / Choose photo (each photo read the same way and appended) plus a typed-item fallback.
