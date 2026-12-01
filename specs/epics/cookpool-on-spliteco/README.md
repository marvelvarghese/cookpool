# Cookpool on SplitEco

**Cookpool becomes a SplitEco partner app. First the clean-up: Tripeco, the
in-repo Spliteco apps, Cookpool's ledger and settle up, and the cooking AI
(stove help, recipe drafts and photos, transcription) all go. Then people sign
in with SplitEco and a kitchen is a SplitEco group. While a cook or grocery run
is in progress, who used what lives only in Cookpool, which gets its own live
layer: real-time updates on every open screen, plus push and inbox notes. When
the run is done, Cookpool sends SplitEco one finalized itemized expense, and
balances, reminders and settling up are SplitEco's.**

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
| SX1 | Clean-up | Tripeco, in-repo Spliteco, ledger, Money pages and the cooking AI removed | SX-2 | |
| SX2 | Continue with SplitEco | One sign-in button; Cookpool's own sign-ins removed | SX-3 | HB1 |
| SX3 | Kitchens are SplitEco groups | Import or create; members and roles read from SplitEco | SX-4 | HB2 |
| SX4 | The live kitchen | Real-time kitchen hub plus push and inbox for in-progress events | SX-5 | |
| SX5 | Finalized bills go to SplitEco | A finished cook or grocery run becomes one finalized itemized expense | SX-6 | HB3 |
| SX6 | Balances and scanning from SplitEco | SplitEco balances per kitchen; receipt scan through SplitEco | SX-7 | HB2 |

## Decided (owner, 2026-12-02)
- SplitEco is the main app and the only sign-in; Cookpool is a sub-app.
- SplitEco owns groups, members, balances, settling up and money notifications.
- Cookpool keeps dish and item prices and who used what; only finalized splits go to SplitEco, where they are freely editable.
- Cookpool runs its own live notification system for the in-progress part.
- Tripeco and the in-repo Spliteco apps are deleted, not moved.
- Cookpool's cooking AI (stove help, recipe drafts and photos, transcription) is switched off for now; receipt scanning uses SplitEco's AI.
- No data migration: Cookpool is unreleased, so tables are dropped, not converted.
