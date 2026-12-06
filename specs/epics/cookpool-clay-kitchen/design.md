# Design — Cookpool Clay Kitchen (CK)

## 1. Visual system: Warm Earthy Mud & Clay

The emerald-and-slate palette from `cookpool-shared-kitchen` (KS) is replaced with the Warm Earthy Mud & Clay palette across light and dark modes (`globals.css`, `components/ks/*`, `.ks-legacy`, and all kitchen routes):

- **Atmospheric Canvas (`.cookpool-canvas`)**
  - Light: `linear-gradient(180deg, #DFD4C8 0%, #ECE4DA 28%, #F4EFE8 65%, #FAF7F3 100%)`
  - Dark: `linear-gradient(180deg, #1E1712 0%, #17110D 45%, #110D0A 100%)`
- **Glass Card (`.glass-card`)**
  - Light: `linear-gradient(135deg, rgba(255,253,250,0.96) 0%, rgba(246,240,232,0.94) 55%, rgba(242,233,222,0.95) 100%)`, border `1.5px solid rgba(255,255,255,0.92)`, shadow `0 10px 28px -10px rgba(74, 55, 40, 0.10)`
  - Dark: `linear-gradient(135deg, rgba(46,36,28,0.94) 0%, rgba(30,23,18,0.96) 100%)`, border `1px solid rgba(212,184,154,0.14)`, shadow `0 14px 32px -10px rgba(0, 0, 0, 0.55)`
- **Ink & Accents**
  - Primary dark ink: `#2B2118` (secondary `#3D2C1E`), dark mode `#F5EFEA` / `#FFFFFF`
  - Primary action (espresso): `#4A3728` (dark: `#9C6644`, ink `slate-950`)
  - Secondary brand accent (clay): `#8C6239` (dark: `#C89F7B` / `#E6CCB2`)
  - Warm tint surface: `#F5EDE4` / `#EDE0D4`, ink `#6F4E37` (dark: `#9C6644/15`, `#E6CCB2`)
  - Dark card/sheet surface: `#1C1612`; dark nav bar: `#17110D/95`; dark segmented active pill: `#3A2B20`; camera box: `#1A1410`
  - Mud separator: `h-px bg-[#4A3728]/10 dark:bg-white/10 shadow-[0_-2px_8px_rgba(74,55,40,0.05)]`
- **Typography**: `Manrope` body, `Plus Jakarta Sans` headings (`h1, h2, h3, .font-display`), `tabular-nums` for amounts and counts.

## 2. Motion & animations

Spring curve `--spring: cubic-bezier(0.22, 1, 0.36, 1)`. All animations respect `@media (prefers-reduced-motion: reduce)`:

- `.screen-enter`: 0.26s spring fade + 8px rise
- `.stagger-item`: 0.28s spring fade + 8px rise with `calc(var(--i, 0) * 28ms)` delay
- `.sheet-enter` / `.sheet-exit` and `.backdrop-enter` / `.backdrop-exit`
- `.scan-line`: 2.1s vertical sweep inside the camera viewfinder
- `.shutter-flash`: 0.3s white flash on capture
- `.detect-pulse`: 2.2s gentle pulse on the live detection pill
- `.add-drawer-sheet`: 0.44s GPU spring `transform` + `border-radius` transition
- `.cam-stage-box`: 0.44s spring `height`, `opacity`, and `transform` transition
- `.pressable:active`: `scale(0.96)`

## 3. Five-slot bottom navigation & Shop relocation

- **Mobile bottom bar**: 5-column grid: `Cook | Pantry | [Center + Add / 📷 Capture] | Activity | SplitEco`.
  - Active tab: `text-[#8C6239] ks-dark:text-[#C89F7B]`; inactive: `text-slate-400`.
  - Center slot (`-mt-6` circular halo):
    - On other tabs: `#4A3728` (dark `#9C6644`) circle with `+` icon and `"Add"` label → navigates to `/add`.
    - On `/add` when drawer snap is `rest` or `cam-max`: morphs to white/`#241B15` bordered circle with `camera` icon and `"Capture"` label → triggers live capture.
    - On `/add` when drawer snap is `full`: shows `+ Add` → commits checked rows.
- **Shop relocation**: Removed from the bottom bar and placed as a button (`shopping-bag` icon + `"Shop"` + count pill) in the Pantry sticky header. `/shop` gains a `chevron-left` Back button returning to `/pantry`.
- **Desktop rail**: Mirrors `Cook | Pantry | Add | Activity | SplitEco` plus quick link to `Shop`.

## 4. Pantry: Kitchen Group Selector & Swipe-to-measure

- **Sticky Header (left)**: Swiggy-style Kitchen Group Selector button with `#8C6239` `map-pin` tile, kitchen name + `chevron-down`, and subline (`Personal · Private` or `{n} members · {m} items`). Tapping opens the **Select a Kitchen Group** bottom sheet with live search, active highlight (`#F5EDE4/70` + `#8C6239` border + `check-circle-2`), and dashed `+ Add New Kitchen Group` action.
- **Swipe-right-to-measure & auto-split**: Horizontal pointer drag on any in-stock pantry row reveals a mud-tinted fill (`bg-[#9C6644]/15 border-r-2 border-[#8C6239]`) and floating pill (`Use {qty} {unit}` or `Use {qty} {unit} · ₹{cost}`). Swiping back left below threshold cancels (`Cancelled`). Releasing commits the usage & auto-split via the existing pantry use API and refreshes stock.

## 5. Camera-first Add page (`/add`)

- **Top bar**: Back to `/pantry`, `"Adding to {kitchen}"`.
- **Wide Camera Viewfinder**: `#1A1410` rounded frame with `#8C6239/45` border, animated scan-line, `"Camera Live"` indicator, tappable detection pill (wired to real camera/file input + Cookpool's existing AI receipt/photo scan API, plus instant demo/quick capture when camera is unavailable), `Receipt | Item` toggle, and shutter flash.
- **3-Snap GPU-Animated Swipeable Drawer**:
  - Snaps: `full` (0px, 0px radius, topbar & cam fade out), `rest` (default ~294px), `cam-max` (~540px, cam expands to ~468px). Controlled by handle drag, tap-to-toggle, or wheel.
  - **Hevy-style Batch Table**: `Item · Unit | Qty | Price | ✓`. Recently used items float to the top with `Recent` tag. Inline editable `Qty` and `Price (₹)` inputs, tick toggle (`#8C6239`), search bar with inline `"Add '{query}'"` custom item creation, **Measurement & Details** modal (8 unit pills: `g, kg, ml, L, pcs, cup, tbsp, tsp`, quick tags, optional note), and `"Add Selected (n) · ₹total"` button committing all ticked items to the active kitchen.

## 6. Activity tab (`/activity`)

- **Sticky Header**: `"Activity"`, `"{kitchen} · {n} entries"`, `"Clear (n)"` when rows selected, `"Filter"` button with active filter badge, and search bar (`Search item or person...`).
- **Filter Activity Modal**: Type (`All | Usage | Added`), Person (`Everyone` + kitchen members), Date (`Any | Today | Yesterday | Earlier`), `Reset` / `Done`.
- **List**: Below Mud separator on white/`#1C1612` surface, grouped by date (`Today`, `Yesterday`, `Earlier`). Each row supports checkbox multi-select (revealing bottom rose `"Delete Selected (n)"` bar) and cancellable swipe-left-to-delete (rose fill + `"Swipe to Delete"` / `"Release to Delete"` pill). Deleting a usage reverses/undoes via the existing kitchen API where permitted, with clear feedback when an entry is already finalized.
- **Pagination**: Infinite scroll loading batches + `"Scroll or tap for more (n left)"` fallback button.

## 7. Alternative rejected

- **Alternative**: Keep the KS emerald palette and only bolt `/add` and `/activity` on top as separate sheets without changing tokens or bottom navigation.
- **Why rejected**: The owner explicitly requested the full Warm Earthy Mud & Clay visual system, spring motion, 5-tab bar with center Add/Capture morph, and Pantry/Add/Activity upgrades from `cookpool_spliteco_shared_kitchen_auto_split-2.html`. Mixing emerald and mud tokens would fracture the app visually and leave Shop occupying a primary tab slot instead of Activity.
