# cookpool-desktop — implementation status

| Milestone | State | PRs |
|---|---|---|
| DK0 — the spec | 🟡 in review | DK-1 |
| DK1 — the desktop frame | 🟡 in progress | DK-2 (#270), DK-3 (dialogs, #269) |
| DK2 — two panes | 🟡 in progress | DK-4 (CanvasSplit, Money) |
| DK3 — Home and Kitchen | 🟡 in progress | DK-5 (Home) |
| DK4 — cooking and dishes | 🟡 in progress | DK-7 (cooking and dishes) |
| DK5 — money | 🟡 in progress | DK-8 (Money) |
| DK6 — groups and You | 🟡 in progress | DK-9 (groups, You) |
| DK7 — the rest | 🟡 in progress | DK-10 (Community, Notifications) |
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
DK-9.1: A group's pane holds a member (from a Money row or a member in Settings): their face, role and balance, then the member actions. Activity rows keep their links (ActivityFeed is shared), so nothing in Activity opens in the pane.
DK-9.2: At desktop a member in Settings opens in the pane and the Settings dialog closes; the member's confirm stays the kit's dialog.
DK-9.3: You's Sign out stays the kit's dialog at desktop (a confirm, not content); every other sheet opens in the pane, `?open=sheet:<id>`, with its title and a Close.
DK-9.4: The group's "+ Add to" button is held (sticky) at the foot of the left column at desktop instead of fixed to the screen.
DK-10.1: The pane shows the target's own page (post, profile, dish), not a copy: `usePathParam` reads a `PathOverride` context naming the address the pane stands for, and `useBack` reads a `PaneBack` context so the page's Back closes the pane. Both are unset below 1024px.
DK-10.2: Which rows open in the pane is decided from the link's href in a capture-phase click on the list (`/p/<id>`, `/u/<handle>`, `/dishes/<id>` without a query); every other link (a split, Money, a group) navigates as today, so the row components are untouched.
DK-10.3: `?open=` is read and written only from 1024px (unlike DK-4's departure 9): below, the feed and the list are exactly as before.
DK-10.4: Notifications' pane also opens a post (`post:<id>`) when a row links one, as Community does.
DK-10.5: The pane's content is capped at 720px and padded 32px; the empty pane reads "Pick a post" / "Pick a notification".
DK-7.1. DK-7: a posted dish has no ingredients, so its left column is the head and what sat under the rows (the menu's actions, Save as recipe); How much did you have, Who had some and the one button are the right column.
DK-7.2. DK-7: the recipe page goes two columns only when it has steps; a recipe without steps stays one column. Plan and Start sit under the steps, at the right column's foot.
DK-7.3. DK-7: step by step's list of steps is new at desktop (the phone has only the segments); a step in it opens that step, as a timer pill does. The ring grows from 104 to 168 and the step's words from 24 to 34.
DK-7.4. DK-7: the dish page's sheets (Share with, Who ate how much, Search every pantry) are unchanged and so are centred dialogs from DK-3.
DK-7.5. DK-7: the Cook tab and `/r/<code>` already capped at 480px; they now cap at 720px from 1024px. The recipe forms, the plan and Cooked! sit in the new kit piece `CanvasNarrow` (display: contents below 1024px).
