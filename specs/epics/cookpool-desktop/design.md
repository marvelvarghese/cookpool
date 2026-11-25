# cookpool-desktop — design

## The rule

**One design, two widths.** Below 1024px the app is exactly what `cookpool-canvas` built. From 1024px the same kit pieces lay out for a big screen. Desktop gets no new colours, words or pieces of its own: it changes only where things sit and how big they are.

## Decisions

1. **Breakpoints.**
   - **Phone:** below 1024px, unchanged.
   - **Desktop:** 1024px and up.
   - **Wide:** 1440px and up adds room, not new layout. Content caps at 1280px, centred.
   - **Why:** tablets in portrait (768–1023) keep the phone layout, which suits touch; 1024 is where a rail plus two readable panes fit.
2. **The rail replaces the floating tab bar.**
   - **Shape:** a 248px left rail with the app mark, Home · Kitchen · Money · You (the same four, the active one as the tab bar's tinted pill with its word), then the + as a full-width primary button that opens the + menu as a popover. At the foot sit the cooking session's bar (when a session is open) and your avatar.
   - **Behaviour:** the rail is sticky and scrolls nothing. It also brings back a quiet link to the admin console for owners, which CV-17's departure 60 had lost.
   - **Why:** a bottom bar on a desktop is a phone habit, and a rail is where desktop apps put the same four places.
3. **Two panes: a list beside what you opened.**
   - **Pairs:** where the phone grows a row into a full-screen layer (a person, a group in Money, a dish from Up for grabs, a split), desktop opens it in a right pane beside the list. The pairs are Money (people/groups | person/group), You (menu | its sheet's content), Notifications (list | the row's target), and Community (feed | post).
   - **Kit piece:** a new `CanvasSplit`. The list keeps its width (380–440px), the pane takes the rest, and the address names what is open (`?open=`), so a link or a refresh lands on the same thing. Back and Escape close the pane. The phone keeps its morph.
   - **Why:** a full-screen layer on a 1440px screen hides the list you were choosing from.
4. **Sheets become centred dialogs.**
   - **Shape:** `CanvasSheet` and `CanvasPanel` at desktop width are a centred card, 480px wide (560px for tall panels), radius 28, on the veil. They close on Escape, the veil, or the ×, and keep their Back step (`useLayerBack`).
   - **Exceptions:** the amount sheet and the + menu are popovers anchored to what was clicked.
   - **Why:** a bottom sheet across a desktop is wide, short and far from the pointer.
5. **Screens.**
   - **Home:** two columns. Left: the switcher, search, actions and Cook tonight. Right: Up for grabs and Needs you.
   - **Kitchen:** the grid goes 5 across (6 from 1440px), the tray docks in the rail's foot, and To buy and the cook list open as dialogs.
   - **Cooking and dishes:**
     - The dish page and a posted dish: two columns, the head and ingredients | sharing and who ate, with the main button at the right column's foot.
     - The recipe page: ingredients | steps.
     - Step by step: the step and timer large in the middle, the list of steps on the left, Meanwhile on the right.
   - **Money:** the balance card over People | Groups on the left, the open person or group on the right. Settle up, Record a payment and Paid a bill are dialogs; What did you buy is a two-column page.
   - **Groups:** a group's page is its head and tabs | the open activity row or member.
   - **You:** the profile and menu | the chosen sheet's content.
   - **Community, Notifications, Stock check and the rest:** the list/detail pairs above, and single pages capped at 720px, centred.
6. **Pointer and keyboard.**
   - **Hover:** every press target gets a hover state (the tint at 60%).
   - **Focus:** a visible focus ring from the kit (`focus-visible` only).
   - **Keyboard:** Tab order follows reading order, Escape closes the top layer, Enter opens a row.
   - **Kept:** the swipe gestures stay phone-only.
7. **Data stays.** No API changes: every screen reads and writes what it does today.

## The alternatives we turned down

- **A wider single page with a rail.** Simpler, but every row still opens over the list, and the second half of a big screen stays empty.
- **A centred phone column with a rail.** Cheapest, but it still reads as a phone app on a desktop, which is the complaint.
- **Designing desktop boards first.** The owner chose to plan from the phone boards. The rules above stand in for the boards, and the review is on stage.
