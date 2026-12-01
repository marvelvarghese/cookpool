# Implementation status

| # | Milestone | State | PR |
|---|---|---|---|
| SX0 | Spec | In review | |
| SX1 | Clean-up | Not started | |
| SX2 | Continue with SplitEco | Not started | |
| SX3 | Kitchens are SplitEco groups | Not started | |
| SX4 | The live kitchen | In review (SX-5) | |
| SX5 | Finalized bills go to SplitEco | Not started | |
| SX6 | Balances and scanning from SplitEco | Not started | |

## Departures from design.md
- SX-5: "dish ready" is the existing `kitchen.dish_posted` kind (its push already says "… is ready to claim"), not a new one.
- SX-5: `POST …/kitchen/cooks` ("I started cooking") exists with its event and push, but no screen calls it yet: a cooking session does not know its kitchen until the dish is posted.
- SX-5: the "inbox" is notifications-worker's recorded row for every note (push only, its email suppressed) plus Home's existing claim cards; there is no new in-app list of notes.
- SX-5: live push kinds are opt-in per kind, like every other push kind (a person turns each on under You → Notifications).
