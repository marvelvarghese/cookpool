# Cookpool on SplitEco

**Cookpool becomes a SplitEco partner app. People sign in with SplitEco, a
kitchen is a SplitEco group, and receipts scan through SplitEco's AI. While a
cook or grocery run is in progress, who used what lives only in Cookpool,
which gets its own live layer: real-time updates on every open screen, plus
push and inbox notes. When the run is done, Cookpool sends SplitEco one
finalized itemized expense, and from then on balances, reminders and settling
up are SplitEco's. Cookpool's ledger, its settle up and the in-repo Spliteco
apps go away.**

## Status

| | |
|---|---|
| State | Backlog: spec under review |
| Key | `SX` |
| Depends on | SplitEco epic `spliteco-hub` (HB) in marvel-eco/opensplit |
| Estimate | About 3 weeks after HB3 is on stage |

## Read in this order
1. [design.md](design.md)
2. [implementation-plan.md](implementation-plan.md)
3. [risks-and-open-questions.md](risks-and-open-questions.md)
4. [IMPLEMENTATION-STATUS.md](IMPLEMENTATION-STATUS.md)

## Milestones

| # | Milestone | What is true when it lands | Task | Needs |
|---|---|---|---|---|
| SX0 | Spec | This doc set is on main | SX-1 | |
| SX1 | Continue with SplitEco | One sign-in button; Cookpool's own sign-ins removed | SX-2 | HB1 |
| SX2 | Kitchens are SplitEco groups | Import or create; members and roles read from SplitEco | SX-3 | HB2 |
| SX3 | The live kitchen | Real-time kitchen hub plus push and inbox for in-progress events | SX-4 | |
| SX4 | Finalized bills go to SplitEco | A finished cook or grocery run becomes one finalized itemized expense | SX-5 | HB3 |
| SX5 | Money lives in SplitEco | Balances read from SplitEco; scan through SplitEco; ledger and settle up removed | SX-6 | HB2 |
| SX6 | In-repo Spliteco retired | Tripeco moved to SplitEco, then spliteco-web/worker deleted | SX-7, SX-8 | HB3 |

## Decided (owner, 2026-12-02)
- SplitEco is the main app and the only sign-in; Cookpool is a sub-app.
- SplitEco owns groups, members, balances, settling up and money notifications.
- Cookpool keeps dish and item prices and who used what; only finalized splits go to SplitEco, where they are freely editable.
- Cookpool runs its own live notification system for the in-progress part.
- Cookpool uses SplitEco's AI through the API.
- No data migration: Cookpool is unreleased, so tables are dropped, not converted.
