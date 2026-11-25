# cookpool-desktop — implementation plan

One task, one PR, on `orun/DK-n-<slug>`. Each screen PR checks its screens at 1024, 1280 and 1440px, light and dark, and at 375px, where nothing may change.

## DK-1: the spec

This doc set and the contracts.

## DK-2: the rail and the desktop frame

The kitchen layout at ≥1024px: the rail (decision 2), no floating tab bar, the main column beside the rail capped at 1280px, the admin console link for owners. Phones are untouched.

## DK-3: dialogs

CanvasSheet / CanvasPanel as centred dialogs at ≥1024px; the amount sheet and the + menu as anchored popovers; Escape and the ×; focus trapped and restored.

## DK-4: two panes

A new kit piece, CanvasSplit (list | pane), driven by `?open=`, with CanvasMorph handing over to the pane at ≥1024px. Back and Escape close it. Money's person/group is the first user.

## DK-5: Home

Two columns as decision 5.

## DK-6: Kitchen

A grid of 5 or 6 across, the tray in the rail's foot, To buy and the cook list as dialogs, and an item's page as a single page capped at 720px.

## DK-7: cooking and dishes

The dish page, a posted dish, the recipe page and step by step in their desktop columns; the new and edit recipe forms capped at 720px.

## DK-8: Money

People | Groups beside the open person or group (CanvasSplit), with its shared splits. Settle up, Record a payment and Paid a bill as dialogs; What did you buy in two columns.

## DK-9: groups and You

A group page is the head and tabs | the open row; You is the menu | the sheet's content in the pane.

## DK-10: Community and Notifications

Feed | post, Notifications list | target, and a profile as a single page.

## DK-11: the rest

Stock check, Explore, the Cook tab, people search, Connect, the join page and every other route on the desktop frame, with no stretched phone layout.

## DK-12: keyboard, pointer, done

Hover and focus everywhere, the keyboard rules (decision 6), a check of every route at 1024, 1280 and 1440, and the status file completed.

**Sequencing:** DK-2, DK-3 and DK-4 come first, since every screen uses the rail, the dialogs and the panes. The screen tasks (DK-5 to DK-11) are independent of one another and can run in parallel, each touching only its screens plus additions to the kit. DK-12 comes last.
