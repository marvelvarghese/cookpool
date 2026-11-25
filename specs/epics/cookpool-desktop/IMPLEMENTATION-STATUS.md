# cookpool-desktop — implementation status

| Milestone | State | PRs |
|---|---|---|
| DK0 — the spec | 🟡 in review | DK-1 |
| DK1 — the desktop frame | 🟡 in progress | DK-2 |
| DK2 — two panes | ⬜ |  |
| DK3 — Home and Kitchen | ⬜ |  |
| DK4 — cooking and dishes | ⬜ |  |
| DK5 — money | ⬜ |  |
| DK6 — groups and You | ⬜ |  |
| DK7 — the rest | ⬜ |  |
| DK8 — keyboard and pointer, and done | ⬜ |  |

## Departures from design.md

1. **DK-2, the + in the rail reads "Add".** The phone's + is a bare icon; a full-width rail button needs its word, so it shows the + icon with "Add" (the + menu's own label).
2. **DK-2, the admin console link is for group owners.** The kitchen API knows roles per group (`myBalances().groups[].role`), not per organization list, so the rail shows the link when you own at least one group.
3. **DK-2, the session bar follows the phone rule on Home.** Home shows its own resume strip, so the rail's session bar stays off Home as the phone's does.
