# cookpool-desktop — implementation status

| Milestone | State | PRs |
|---|---|---|
| DK0 — the spec | 🟡 in review | DK-1 |
| DK1 — the desktop frame | 🟡 in progress | DK-2 (#270), DK-3 (dialogs, #269) |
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
4. DK-3: the amount popover is 360px wide; design.md gives no size. Below the tile, or above it when the tile sits in the lower part of the window.
5. DK-3: `CanvasPlusMenu` takes an optional `anchor` and is a popover from 1024px when given one, a centred dialog without. No live screen uses it at desktop: the floating + is hidden from 1024px and DK-2's rail (`desktop-rail.tsx`) draws its own + popover, so this is the kit piece's capability only.
6. DK-3: the desktop × on `CanvasSheet`, the focus trap and the `tabindex` are client-only (`useMinWidth(1024)`), so the server and the phone render the same markup as before; the only phone-side change is a `cv-handle` class on the handle, which only the desktop rule hides.
