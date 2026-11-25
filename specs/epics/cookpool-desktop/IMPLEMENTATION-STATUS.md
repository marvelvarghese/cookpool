# cookpool-desktop — implementation status

| Milestone | State | PRs |
|---|---|---|
| DK0 — the spec | 🟡 in review | DK-1 |
| DK1 — the desktop frame | 🟡 in progress | DK-2 (#270), DK-3 (dialogs, #269) |
| DK2 — two panes | 🟡 in progress | DK-4 (CanvasSplit, Money) |
| DK3 — Home and Kitchen | 🟡 in progress | DK-5 (Home), DK-6 (Kitchen, #276) |
| DK4 — cooking and dishes | ⬜ |  |
| DK5 — money | 🟡 in progress | DK-8 (Money) |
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
7. DK-4: Settle up and Record a payment stay in the pane at desktop, layered over the person or group (each pane layer fills the pane and scrolls on its own), rather than becoming a CanvasPanel dialog. The flow has its own head with a Back step (pick → pay), which a dialog's title and × would duplicate, and the list stays in view beside it. The Who paid? picker is still a CanvasSheet, so it is a centred dialog (DK-3).
8. DK-4: the empty pane reads "Pick a person or a group"; the phone has no such state, so the words are new.
9. DK-4: `?open=` is written only from 1024px (the phone's address is unchanged), but it is read at every width: `?open=person:<id>` or `?open=group:<id>` lands with it open on the phone too, as a morph.
10. DK-4: a pane layer appears with the kit's `cv-rise`, not the morph's grow-from-the-row; the morph's clip and transform belong to a full-screen layer.
DK-5.1. DK-5: the cooking session you left (Resume), which design.md does not place, sits in the left column above Cook tonight, keeping the phone order; the two columns are equal and top-aligned, 1120px wide at most.
DK-8.1: Paid a bill is a centred 720px page, not a dialog: it has its own address (`/groups/<slug>/expense`), its Which group?/Who paid?/How to split panels are already dialogs, and a dialog over an empty page would duplicate them. The Save is held (sticky) at the page's foot.
DK-8.2: Settle up and Record a payment stay in the pane (DK-4's departure 7); the pane's content is capped at 640px, its buttons at 440px.
DK-8.3: The split detail stays the kit's CanvasPanel, which is a centred dialog from 1024px (DK-3); no new piece.
DK-8.4: `/money/group` and `/money/add-group` are wrapped in a 720px cap at desktop; at 375px the wrapper has no classes that apply.
DK-6.1. DK-6: docked in the 248px rail, the tray keeps its pieces and words but stacks them: "n picked" on its own line, Log and Cook side by side beneath, since the three in one row do not fit 216px. It sits above the cooking session's bar in the rail's foot, through a `rail-dock` slot the rail adds (the rail is not restyled).
DK-6.2. DK-6: To buy and the cook list were already `CanvasPanel`s, so DK-3 made them centred dialogs; DK-6 changes neither.
DK-6.3. DK-6: the 720px cap wraps the item's route only (`/pantry/<item>`); its stock check (`/pantry/<item>/check`) is left to the Stock check task. Held bars (`CV_HELD_BAR`, fixed and 480px) on Add item stay centred on the window, not on the capped page.
