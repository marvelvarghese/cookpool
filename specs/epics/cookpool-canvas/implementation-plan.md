# cookpool-canvas — implementation plan

One task, one PR, on `orun/CV-n-<slug>`. Each screen PR attaches light and dark 375px screenshots from stage beside the board, and deletes what it replaces.

- **CV-1** the spec.
- **CV-2** the canvas kit (`components/canvas/*`) with render tests; the Shared pieces board, piece by piece.
- **CV-3** a quiet frame: the new frame drops the install card, banners and inline prompts; one toast line at the top; the tab bar and + exactly the board's.
- **CV-4** Home exactly the board's.
- **CV-5** Kitchen: header with Cook-from and basket, search, cook strip, grid, Up for grabs; deletes the pre-canvas pantry list components.
- **CV-6** amount sheet, tray (Log · Cook carrying the picks), cook list sheet, To buy sheet.
- **CV-7** the dish page (cook): header with Save recipe, Cost · Makes · Each, Served by, ingredient steppers, Share with / How to split / Who ate rows and their sheets.
- **CV-8** a dish to claim (member): How much did you have, Finalize for the cook.
- **CV-9** the recipe page and step by step (the new boards).
- **CV-10** Money: balance card, People | Groups, a person (grows from the row), Settle up and Record a payment.
- **CV-11** Paid a bill and What did you buy (with Scan the receipt).
- **CV-12** the group page and its sheets (Add, Invite, Settings, member actions, confirm, New group, Join).
- **CV-13** You and its sheets.
- **CV-14** Community; **CV-15** Stock check; **CV-16** Notifications (and Home's Needs you reading it).
- **CV-17** remove every pre-canvas new-frame screen left, with their tests; the Feature map shows none NEXT.
- **CV-18** switch prod to the new frame, **only on the owner's word** after they check stage.

**Sequencing:** CV-2 and CV-3 come first, since every screen needs them. CV-16 lands before CV-17 so nothing that the banners said is lost.
