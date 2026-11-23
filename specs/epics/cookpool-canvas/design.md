# cookpool-canvas — design

## The rule

**A screen is done when it matches its board.** That means the board's structure, the words exactly, the spacing and radii, the colours from the Tamarind tokens, the food icons, and the motion. Every screen is checked at 375px in light and dark against the board, by side-by-side screenshots on stage.

## Decisions (owner, 2026-11-23)

1. **The canvas wins.** Where today's new frame and the canvas differ, the canvas is right. That includes features the canvas drew differently: the tray's Cook carries the picks, Save recipe is on the dish page's header, and To buy is a sheet.
2. **Nothing overlaps the page.** The frame shows the page, the floating tab bar, the + and one toast line, and nothing else. Install prompts, banners and inline notification cards leave the frame; what they said lives in **Notifications** (the canvas's Inbox board), and Home's "Needs you" shows its first rows.
3. **One kit.** `components/canvas/` holds every piece the boards repeat: screen shell, back button, white card, row, food tile, segmented switch, unit switch, big stepper, toggle, radio row, sheet (with drag handle), morph (grow from a rect or a point), tray, toast, tab bar and + menu. A screen composes kit pieces, with no one-off styles.
4. **Delete as you go.** Each screen task removes the pre-canvas components and tests it replaces, in the same PR. The prod frame (`newFrame()` false) is not touched until CV-18.
5. **Screens without a board were designed first** (Recipe, Step by step, Community, Stock check, Notifications). Any screen still without one gets a board before it is built.
6. **Data stays.** No API changes: the screens read and write what the masala epic and before made available.

## The alternative we turned down

**Restyling today's new-frame components in place (as TM did).** It is faster per screen, but it keeps the old structure, extra cards, banners and prompts underneath, and that is exactly the overlap the owner saw. A clean rebuild on one kit, deleting the old as it goes, is the only way the app ends up *exactly* the canvas.
