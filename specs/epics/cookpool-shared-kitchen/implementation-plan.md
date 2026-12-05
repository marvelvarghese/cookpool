# Implementation plan

One task, one PR, in order. KS-2 lands first (the kit and the tabs); KS-3..KS-9
build on it and may run in parallel when they touch different screens; KS-10
audits parity; KS-11 deletes.

| Task | PR scope |
|---|---|
| KS-1 | this spec |
| KS-2 | `components/ks/*` kit, tokens/fonts, tab bar (Cook · Pantry · Shop · SplitEco), `/shop` + `/spliteco` routes, default to Pantry |
| KS-3 | Pantry screen, kitchen picker + new group sheet, rows, swipe-to-use, use sheet UI |
| KS-4 | worker: item category/tag/use-by columns, use → SplitEco expense, low → shopping list |
| KS-5 | catalogue add + configure, scan sheet (receipt via SplitEco, multi-photo queue) |
| KS-6 | Cook tab recipe list + recipe cook page with ratio scaler, steps, timers |
| KS-7 | Cooked drawer, post to pantry as servings, finalize split 4 modes |
| KS-8 | Shop tab |
| KS-9 | SplitEco tab |
| KS-10 | Settings & Profile, parity audit with a browser pass |
| KS-11 | delete old frame, Home/Groups/You roots, Tamarind canvas kit leftovers, ledger/money leftovers |
