# Implementation Plan — Cookpool Clay Kitchen (CK)

## Sequencing

1. **CK0 (`CK-1`)** lands the design of record and contracts.
2. **CK1 (`CK-2`)** lands the shared Mud & Clay design tokens, CSS animations, `Ks*` kit updates, 5-tab bottom bar + center action context, and Shop relocation so every subsequent screen builds on the new palette and navigation shell.
3. **CK2 (`CK-3`)** upgrades the Pantry tab with the Swiggy-style Kitchen Group Selector sheet and swipe-right-to-measure gesture.
4. **CK3 (`CK-4`)** builds the `/add` camera-first page and 3-snap batch drawer wired to the center Add/Capture button.
5. **CK4 (`CK-5`)** builds the `/activity` tab with filters, multi-select, swipe-left-to-delete, and infinite scroll, and closes out `IMPLEMENTATION-STATUS.md`.

---

## CK0 — Spec (`CK-1`)

**Done when:**
- `specs/epics/cookpool-clay-kitchen/{README,design,implementation-plan,risks-and-open-questions,IMPLEMENTATION-STATUS}.md` exist on `main`.
- `tasks/CK-1.TaskContract.yaml` through `tasks/CK-5.TaskContract.yaml` exist on `main`.

## CK1 — Mud & Clay theme, motion, 5-tab bar & Shop move (`CK-2`)

**Done when:**
- `globals.css` defines the Warm Earthy Mud & Clay `.cookpool-canvas`, `.glass-card`, `.ks-legacy`, and spring keyframes (`ksScreenEnter`, `ksRowStagger`, `ksSheetUp`, `ksScanLine`, `ksShutterFlash`, `ksDetectPulse`, `.add-drawer-sheet`, `.cam-stage-box`).
- `components/ks/*` (`ui.tsx`, `sheet.tsx`, `toast.tsx`, `pushed.tsx`, `cook-ui.tsx`, `cooked-ui.tsx`, `settings-sheet.tsx`, `profile-ui.tsx`, `item-icon.ts`) and kitchen screens (`ks-pantry-ui.tsx`, `ks-shop-ui.tsx`, `spliteco-tab-ui.tsx`, `desktop-rail.tsx`) use the Mud & Clay palette in both light and dark modes.
- Mobile bottom bar renders the 5-slot grid (`Cook | Pantry | + Add/Capture | Activity | SplitEco`) with the raised circular center action button that morphs to `Capture` when `/add` drawer is not `full`.
- `Shop` is accessible from the Pantry sticky header with badge count, and `/shop` has a Back button to `/pantry`.
- `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.

## CK2 — Pantry group selector & swipe-to-measure (`CK-3`)

**Done when:**
- Pantry sticky header renders the Swiggy-style Kitchen Group Selector (`map-pin`, kitchen name + chevron, member & item count) opening the searchable **Select a Kitchen Group** sheet with `+ Add New Kitchen Group`.
- Swiping right on an in-stock pantry row displays the mud-tinted fill and floating `Use {qty} {unit}` / `₹{cost}` pill, cancels cleanly when dragged back left, and commits usage & auto-split on release.
- Pantry list sits below the Mud separator on the full-height white/`#1C1612` surface with the swipe hint.
- Unit tests cover swipe quantity/cost math and group selector filtering; `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.

## CK3 — Camera-first Add page & 3-snap batch drawer (`CK-4`)

**Done when:**
- `/add` renders the top bar, wide `#1A1410` camera viewfinder (scan-line, live camera/photo/receipt capture, `Receipt | Item` toggle, shutter flash), and GPU-animated 3-snap drawer (`full`, `rest`, `cam-max`).
- The center nav button morphs to `Capture` on `/add` when drawer is in `rest`/`cam-max` and to `Add` when in `full`.
- The drawer renders Hevy-style rows (`Item · Unit | Qty | Price | ✓`), floats recently used items to the top, supports search + inline `"Add '{query}'"`, opens the **Measurement & Details** modal (8 units, quick tags, note), and commits checked rows to the active kitchen.
- Unit tests cover batch row state, recent ordering, and snap logic; `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.

## CK4 — Activity tab with filters, swipe-delete & infinite scroll (`CK-5`)

**Done when:**
- `/activity` renders the sticky header with search bar, `Filter` button + count badge, and `Filter Activity` modal (Type, Person, Date, Reset/Done).
- Entries are grouped by date below the Mud separator on white/`#1C1612`, support multi-select checkboxes + bottom `Delete Selected (n)` bar, cancellable swipe-left-to-delete, and infinite scroll pagination + `Load more`.
- Unit tests cover activity filtering, date grouping, and batching; `IMPLEMENTATION-STATUS.md` is updated; `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass.
