# Cookpool x Spliteco prototype — Feature-Parity Inventory

Source: `stripped.html` (2044 lines). Title: "Cookpool × Spliteco — Shared Kitchen & Auto-Split". Currency INR, `en-IN` locale.

Reachability note: `openRecipeModal`, `markCooked`, `openTimersModal`, `startQuickTimer` (from UI), `toggleTimer`, `cancelTimer` exist but **no visible control opens them** (dead code in prototype). The 1s timer ticker still runs and toasts. `updateTimerBadge()` is a no-op. Build them anyway for parity but flag as "unreachable in prototype". Settings is only reachable from the "R" avatar on the Cook tab header.

---

## 1. Visual system

### Fonts
- Google Fonts: **Manrope** 400/500/600/700/800 (body, Tailwind `font-sans`), **Plus Jakarta Sans** 600/700/800 (`font-display`; also all h1/h2/h3).
- Body letter-spacing `-0.01em`; headings `-0.025em`. `.tabular-nums` used on all numbers/money.
- Fallbacks: `-apple-system, BlinkMacSystemFont, sans-serif`.
- Selection: `selection:bg-emerald-600 selection:text-white`. `-webkit-tap-highlight-color: transparent`. `antialiased`.

### Theme mechanics
- Tailwind `darkMode: 'class'`; `html.dark` toggled by `applyTheme()` from `state.theme` ('light'|'dark'). Default light.

### Color tokens
| Role | Light | Dark |
|---|---|---|
| Page body bg | `radial-gradient(circle at 50% 0%, #CBD5E1 0%, #94A3B8 100%)` | `radial-gradient(circle at 50% 0%, #1E293B 0%, #090D12 100%)` |
| Body text | `#0F172A` | `#F8FAFC` |
| `.cookpool-canvas` (app bg) | `linear-gradient(180deg, #D5E3DC 0%, #E7EFEA 28%, #F3F6F5 65%, #F8FAFC 100%)` | `linear-gradient(180deg, #0D131A 0%, #111822 45%, #090D12 100%)` |
| Primary button | `bg-[#0F172A] text-white` | `dark:bg-emerald-500 dark:text-slate-950` |
| Accent | emerald-600 (`text-emerald-600`, `bg-emerald-600`) | emerald-400 text / emerald-500 bg |
| Surface card/sheet | `bg-white`, `border-slate-200/80` | `bg-[#121821]`, `border-white/10` |
| Segmented active pill | `bg-white shadow-sm text-slate-900` | `bg-[#1E293B] text-white` |
| Segmented track | `bg-slate-100` | `bg-white/10` |
| Secondary button | `bg-white border-slate-200 text-slate-800` | `bg-white/10 border-white/10 text-white` |
| Muted text | slate-500 / slate-400 | slate-400 |
| Danger / owe / low | rose-500/600 | rose-400 |
| Pending badge | `bg-amber-100 text-amber-800` | same |
| Split badge | `bg-emerald-100 text-emerald-700` | same |
| Nav bar | `bg-white/95 backdrop-blur-xl border-t border-slate-200/70` | `bg-[#0F1419]/95 border-white/10` |
| Modal sheet | `bg-white` | `bg-[#121821]` |
| Backdrop | `bg-slate-950/50 backdrop-blur-sm` | same |
| Scanner viewport | `bg-[#0D131A] border-slate-800` | same |
| Settings dark-active button | — | `bg-emerald-500 text-slate-950` |

Member avatar colors: You `bg-[#0F172A] text-white`; Anu `bg-emerald-600`; Manu `bg-sky-600`; Sreehari `bg-amber-600`; Jithin `bg-purple-600`; unknown fallback `bg-slate-500`, initials `?`, name `Member`.

Item icon palette (`getItemIcon(name, category)`, checked in order by lowercase name substring):
1. `milk` → lucide `milk`, `bg-sky-50 text-sky-600` / dark `bg-sky-500/15 text-sky-400`
2. `egg` → `egg`, amber-50/amber-600 (dark amber-500/15, amber-400)
3. `oil`|`honey`|`soy` → `droplet`, yellow-50/yellow-600
4. `coffee`|`espresso` → `coffee`, `bg-stone-100 text-stone-700` (dark stone-500/20, stone-300)
5. `salmon`|`fish` → `fish`, rose-50/rose-600
6. `chicken`|`meat` → `drumstick`, orange-50/orange-600
7. `rice`|`quinoa`|`oat`|`pasta` → `wheat`, amber-50/amber-700
8. `bread` → `croissant`, orange-50/orange-600
9. `cheese`|`paneer`|`butter`|`yogurt` → `sandwich`, indigo-50/indigo-600
10. category `Produce` → `leaf`, emerald-50/emerald-600
11. else → `package`, `bg-slate-100 text-slate-600` / `bg-white/10 text-slate-300`

### Gradients / surfaces
- `.glass-card` light: `linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(242,248,245,0.92) 55%, rgba(240,247,255,0.95) 100%)`, border `1.5px solid rgba(255,255,255,0.95)`, shadow `0 10px 28px -10px rgba(15,23,42,0.08)`.
- `.glass-card` dark: `linear-gradient(135deg, rgba(30,41,59,0.92) 0%, rgba(18,24,33,0.95) 100%)`, border `1px solid rgba(255,255,255,0.10)`, shadow `0 14px 32px -10px rgba(0,0,0,0.5)`.
- Recipe image overlays: card `bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent`; cook page `from-slate-950/85 via-slate-950/20 to-transparent`; recipe modal `from-slate-950/85 via-transparent to-transparent`.
- Scan line: `bg-gradient-to-r from-transparent via-emerald-400 to-transparent`, h-0.5, inset-x-6.
- White "drawer" list panels: `rounded-t-[26px] shadow-[0_-8px_30px_rgba(15,23,42,0.05)]`.

### Radii
- Phone frame `sm:rounded-[36px]`; sheets/drawers `rounded-t-[26px]`; cards `rounded-2xl`; buttons/inputs `rounded-xl`; small chips `rounded-lg`/`rounded-md`; tag chip `rounded`; avatars `rounded-full`; pills `rounded-full`.

### Shadows
- Frame: `sm:shadow-[0_30px_80px_-15px_rgba(15,23,42,0.30)]`, `sm:ring-1 sm:ring-slate-900/10 dark:sm:ring-white/10`.
- Buttons `shadow-sm` / primary CTAs `shadow-md`; modal `shadow-2xl`.

### Animations
- `--spring: cubic-bezier(0.22, 1, 0.36, 1)`.
- `screenEnter` (opacity 0→1, translateY 8px→0) `.screen-enter` 0.26s spring — every screen root.
- `rowStagger` same keyframe, `.stagger-item` 0.28s spring, `animation-delay: calc(var(--i)*28ms)`, starts opacity 0 — recipe cards, pantry rows, shop rows, balance rows.
- `sheetUp` translateY 100%→0, `.sheet-enter` 0.34s spring.
- `sheetDown` 0→100%, `.sheet-exit` 0.22s `cubic-bezier(0.4,0,1,1)`.
- `backdropIn` 0.22s ease-out; `backdropOut` 0.2s ease-in.
- `scanLine` 2.1s ease-in-out infinite: 0% translateY(4px) opacity .25 → 50% translateY(130px) opacity .95 → 100% back.
- `.pressable`: transition transform 0.18s spring, background-color 0.16s ease; `:active { transform: scale(0.96) }`.
- `.no-scrollbar` hides scrollbars.

### Toast
- Root `#toast-root`: `absolute bottom-24 inset-x-4 z-50 pointer-events-none flex-col gap-2`. Only one toast at a time (root cleared).
- Pill: `mx-auto w-fit max-w-[88%] px-3.5 py-1.5 rounded-full bg-slate-900/85 dark:bg-white/90 backdrop-blur-md text-white dark:text-slate-950 shadow-md text-[11px] font-medium`, leading dot `w-1.5 h-1.5 rounded-full bg-emerald-400 dark:bg-emerald-600`, text truncated.
- Visible 1700ms, then fades opacity 0 + translateY(4px) over 200ms, removed.

### Bottom sheet / modal (`showModal`)
- `#modal-root` absolute inset-0 z-50 inside phone frame.
- Backdrop click (on itself) closes. Sheet `w-full rounded-t-[26px] max-h-[90%] overflow-y-auto no-scrollbar`.
- Drag handle: `py-2.5` area, bar `w-10 h-1.5 bg-slate-200 dark:bg-white/15 rounded-full`, `cursor-grab`.
- Swipe-down to close (pointer + touch): ignored if starting on input/textarea/select; activates when dy>8 and sheet scrollTop≤1; upward drag >8 cancels; sheet follows finger (translate3d); release >85px → close, else spring back (`transform 0.34s var(--spring)`).
- `closeModal`: swap to sheet-exit/backdrop-exit, clear after 240ms. Actions that close then re-render use `setTimeout(..., 200)` (group select 180ms).
- Re-opening a modal (e.g. re-render inside modal) replaces content and replays sheet-enter.
- Standard modal header: title (font-display bold lg) + close button `w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/10` with lucide `x`.

### Phone frame / layout
- `#app`: `w-full max-w-[412px] h-screen sm:h-[844px] cookpool-canvas`, centered, `sm:p-4` body padding, overflow hidden, flex column.
- `<main id="main-content">` flex-1, `overflow-y-auto no-scrollbar`; toggles to `overflow-hidden` on Pantry and on the cook page (they manage their own internal scroll). `navigate()` scrolls main to top smoothly.
- No top app bar shared — each screen has its own header.

### Bottom nav (4 tabs, no center button)
`grid grid-cols-4`, `px-4 pt-1.5 pb-2.5 z-30`. Each tab: pressable column, icon `w-5 h-5`, label `text-[11px] font-semibold`, `py-1.5 rounded-xl gap-1`.
| Order | Key | Lucide | Label |
|---|---|---|---|
| 1 | cook | `utensils` | Cook |
| 2 | pantry | `package` | Pantry |
| 3 | shop | `shopping-bag` | Shop |
| 4 | spliteco | `split` | Spliteco |
Active: `text-emerald-600 dark:text-emerald-400`; inactive `text-slate-400`. No pill/indicator. Default `activeTab: 'pantry'`.

---

## 2. Screens

### 2.1 Pantry (`renderPantryView`) — fixed header + internally scrolling list
Header block `px-5 pt-4 pb-3 space-y-3`:
1. **Group selector button** (Swiggy-style) → `openSwiggyGroupSelector()`:
   - Icon tile `w-10 h-10 rounded-xl bg-emerald-600 text-white` lucide `map-pin`.
   - Pantry name `font-display font-extrabold text-base` + lucide `chevron-down` emerald.
   - Subline: `Personal · Private` or `{n} members`, then ` · {count} items`.
2. **Scan button** (title "Scan Receipt or Photos"): lucide `scan-line` emerald + "Scan" → `openScanReceiptOrPhotoModal('receipt')`.
3. **Add button** (primary): lucide `plus` + "Add" → `openCatalogueAddModal()`.
4. **Search bar**: lucide `search`, input placeholder "Search pantry items or who bought...", live filter (`state.pantrySearch`); when non-empty shows clear `x` button (sets ''). Matches name, buyer name, category, tag, note.
5. **Category chips** (horizontal scroll): `All`, `Low ({lowCount})`, `Produce`, `Dairy & Eggs`, `Grains`, `Proteins`, `Pantry`. Active `bg-emerald-600 text-white`; inactive white/border. Low = remaining/total < 0.25.
6. **Swipe hint**: lucide `move-horizontal` emerald + "Swipe right on any item to measure & auto-split".

List sheet: white `rounded-t-[26px]` panel, `divide-y`, items sorted by `useByDays` asc. Each row (`.pantry-swipe-card`, stagger):
- Hidden swipe fill (emerald-500/15, right border emerald-500) and swipe pill (right side, primary colors, `text-[11px] font-bold`).
- Icon tile `w-9 h-9 rounded-xl` from `getItemIcon`.
- Name `font-semibold text-[14px]`; optional **tag chip** (`bg-emerald-50 text-emerald-700 text-[9px] font-bold`); **low dot** `w-1.5 h-1.5 bg-rose-500` when pct<25.
- Meta line: personal pantry → `₹price`; shared → `{You|buyer} · ₹price`; then ` · {useByLabel}` (rose-600 semibold when useByDays ≤1); then ` · {note}` italic slate-400.
- Right: `{remainingQty} {unit}` bold + progress bar `h-1` (fill emerald-500, or rose-500 when low), width = pct.
- **Use** button (`bg-slate-100 text-[11px] font-bold`) → `openUseItemModal(id)` (stopPropagation).
- Row tap (unless just swiped) → `openUseItemModal(id)`. Hover `bg-slate-50/70`.
- Empty state: "No items here yet" / "Tap Add or Scan to stock this shared kitchen."

### 2.2 Cook list (`renderCookView`, no recipe selected)
1. Header: icon tile `bg-emerald-600` lucide `chef-hat`; "Cookpool" (display bold lg) + active pantry name subline.
2. **Cooked button**: lucide `utensils-crossed` emerald + `Cooked` or `Cooked ({pendingCount})` → `openCookedDrawer()`.
3. **Avatar "R"** button `w-10 h-10 bg-[#0F172A] dark:bg-emerald-600` → `openSettingsModal()`.
4. Search: placeholder "Search recipes...", filters by title (`state.recipeSearch`).
5. Filter chips: `All recipes` (all), `Ready now (0 missing)` (missingCount 0), `Under 20m` (timeMin ≤20). Active primary colors.
6. Recipe cards (sorted by missingCount asc, stagger, whole card → `openCookPage(id)`):
   - Image h-44 with gradient overlay.
   - Top-left badge: `✓ 0 missing · Cook now` (bg-emerald-500 white) or `{n} missing` (white/95).
   - Top-right: `{timeMin} min` (`bg-slate-950/75 backdrop-blur-md`).
   - Bottom: `{SOURCE} · {matchPct}% match` (uppercase tracking-wider emerald-300 10px) + title (display bold lg white).
   - Footer: `{kcal} kcal · {proteinG}g protein` + "Open & Scale" + `chevron-right` (emerald).
   - No empty state for zero results.

### 2.3 Cook page / recipe detail (full page, `state.selectedRecipeId` + `cookDraft`)
- Sticky top bar (border-b): back `chevron-left` button (w-10 h-10) → `closeCookPage()`; centered truncated title; **Save** button (emerald text) → `saveRecipeCustomizations()` (toast `Saved "{title}" recipe tweaks`).
- Scroll body:
  1. Hero image h-40, overlay; `{timeMin} min · {round(kcal*ratio)} kcal` emerald-300; title h1 white; cost chip `bg-white/95` = formatINR(round(estDishCost)).
  2. **Main Ingredient Ratio** glass card: label "Main Ingredient Ratio" (10px uppercase emerald), main ingredient name; `−` button → scale to max(1, round(qty*0.75)); number input (w-16, onchange → scale); unit label; `+` button → round(qty*1.25). Preset row `0.5x`, `1x`, `1.5x`, `2x` → baseMainQty*mult; active when |ratio-mult|<0.05 (primary colors).
  3. **Ingredients ({checked}/{total})** card, hint "Uncheck or edit qty": each row checkbox (emerald-600 filled + `check` icon when on; row opacity-45 when off) → `toggleCookIngredient(idx)`; qty number input → `updateCookIngredientQty` (main ingredient rescales everything); unit label.
  4. **Steps** card: each step tile number badge (emerald-100) + text; tap toggles `checkedSteps[i]` → opacity-50 line-through. (Step timers NOT shown here.)
  5. Primary CTA `Cooked! Save (₹{estDishCost})` → `saveToCookedList()`.

### 2.4 Shop (`renderShopView`)
1. Header: h1 "Shopping List" (26px), sub "Low items & last paid prices"; `+ Item` button → `openCatalogueAddModal()` (adds to pantry, not list).
2. Glass summary card: "Restock & Share" (10px uppercase emerald); `{checkedCount} items · ₹{checkedTotal}` (extrabold xl); "Adds to {activePantry}"; button lucide `package-plus` "Bought & Stock" → `restockCheckedToPantry()`.
3. List card rows (stagger, tap → `toggleShopItem(id)`): checkbox `w-6 h-6 rounded-lg` (emerald when checked); name (slate-400 when unchecked); reason; last price right.
   - No empty state (renders empty card).

### 2.5 Spliteco (`renderSplitecoView`)
1. Header: h1 "Spliteco" (26px) + badge "Auto-Synced" (emerald-100); sub "Usage-based splits from shared pantries".
2. Two glass stat cards: "Owed to you" (emerald-600, `formatINR(owedToYou, true)`), "You owe" (rose-600).
3. White drawer with segmented control: `Balances ({nonzero count})` | `Activity ({expenses.length})`.
4. **Balances** list (every member except you, stagger): avatar circle w-9; name; status line: `Settled` (slate-400) / `Owes you ₹x.xx` (emerald) / `You owe ₹x.xx` (rose). Right: if nonzero, button `Got it` (net>0, secondary) or `Pay UPI` (net<0, primary) → `settleSpliteco(id, net)`; else `✓`.
5. **Activity**: filter chips `All activity`, `You used` (usedBy=you & paidBy≠you), `Others used` (paidBy=you & usedBy≠you). Grouped by `dateLabel` headers (10px uppercase slate-400), insertion order. Row: user avatar square `w-8 h-8 rounded-xl`; title (13px); `{user} used · Paid by {payer}`; amount right: `+₹` emerald if you paid, `-₹` rose if you used, else slate-500 no sign. Empty: "No matching activity".

---

## 3. Modals / sheets

### 3.1 Kitchen group selector (`renderSwiggyGroupModal`)
- Title "Select a Kitchen Group" + close.
- Search (slate-100 bg) placeholder "Search for your flat, villa, or office..." — live filter by name (rerenders modal).
- Pantry rows (max-h-64 scroll): icon tile lucide `users` (memberIds>1) or `home`; active tile emerald-600, row `bg-emerald-50/70 border-emerald-500`, trailing `check-circle-2`. Name; sub `Personal · No Spliteco splits` or `{n} members · Shared`, + ` · {count} items`. Tap → set activePantryId, save, close, render after 180ms.
- Dashed button `plus` "Add New Kitchen Group" → `openNewPantryGroupModal()`.

### 3.2 New Kitchen Group
- Title "New Kitchen Group" + close (non-pressable). Input placeholder "Group name (e.g. Goa Beach House)". Button "Create Kitchen Group" → `saveNewPantryGroup()`: empty → toast "Enter group name"; else push `{id:'g_'+now, name, memberIds:[u_rahul,f_anu,f_manu]}` (no isPersonal), set active, toast `Created "{name}"`.

### 3.3 Use item (`renderUseItemModal`)
- Eyebrow: `Your item` or `Bought by {buyer}` + ` · {remaining} {unit} left`; title `Use {name}`; close.
- 4 preset buttons (active = amount & unit equal, primary colors):
  - ml: `1 tbsp`, `100 ml`, `1 cup`, `500 ml`
  - g: `50 g`, `100 g`, `1 cup`, `250 g`
  - pcs: `1 pc`, `2 pcs`, `3 pcs`, `All` (remainingQty)
- Amount input (label "Amount"; oninput updates preview text in place without rerender) + Measurement select (label "Measurement"; options = keys of UNIT_CONVERSIONS[unit]; change rerenders).
- Glass preview: "Auto-Split on Spliteco"; `{round(baseUsed)} {unit} of {totalQty} {unit}`; amount `₹0` if mine else `₹x.xx`; caption `You own this item` / `Owed to {buyer}`.
- CTA: `Use from Pantry` (mine) or `Use & Auto-Split ₹x.xx` → `confirmUseAndSplit()`. Toast `Used {amount} {unit} {name}` or `Used {name} · Auto-split ₹x.xx to {buyer}`.
- Default amount: 100 for ml/g, 1 for pcs, capped at remaining; unit = item unit.
- Note: personal pantry not special-cased here (only ownership matters).

### 3.4 Catalogue add — list step
- Eyebrow `Adding to {pantry}`; title "Pick Kitchen Item"; close.
- Search placeholder "Search 28+ kitchen staples..." (name or category).
- Rows: icon tile w-8; name; `{category} · ~{defaultQty} {unit}`; `chevron-right` → `selectCatalogueItem`.
- No match: "Not in catalogue?" + button `Configure "{query}"` (emerald) → custom draft `{category:'Pantry', unit:'pcs', qty:1, price:100, days:7}`.

### 3.5 Catalogue add — configure step
- Back `arrow-left` (clear draft → list), eyebrow pantry name, title item name, close.
- 3-col fields: Quantity (number), Unit (select `ml`,`L`,`g`,`kg`,`pcs`), Price (₹).
- Shared pantries only: "Bought by" row with select of pantry members (default you).
- "Tag (optional)" chips: `Breakfast`, `Dinner`, `Urgent`, `Organic`, `Shared` (toggle single; active emerald-600).
- "Note (optional)" input placeholder "e.g. For Sunday biryani, save for breakfast...".
- CTA `Add to {pantry}` → `commitAddDraft()` (L→ml ×1000, kg→g ×1000; personal forces boughtBy=you; useByLabel `Tomorrow` if days≤1 else `In {days} days`). Toast `Added {name}`.

### 3.6 Scan receipt / Multi-photo (fixed height `h-[500px]`)
- Eyebrow `Adding to {pantry}`; title `Scan Grocery Receipt` / `Multi-Photo Capture`; close.
- Segmented tabs `Receipt OCR` | `Multi-Photo` (`switchScanMode`, updates in place, resets queue).
- Dark viewport h-36 with animated scan line.
  - Receipt: "Receipt Detected · 4 Items", `Total ₹934 · Ready to add to {pantry}`. Queue preset: Fresh Milk 1000 ml ₹64 4d; Avocados 4 pcs ₹280 4d; Paneer Block 200 g ₹110 5d; Olive Oil 500 ml ₹480 180d.
  - Multi: `Tap to snap multiple items ({n} captured)`; buttons `+ Tomatoes` (500 g ₹45 6d, Produce), `+ Eggs` (Organic Eggs 12 pcs ₹144 10d), `+ Coffee` (Espresso Beans 250 g ₹390 60d) → `snapMultiItem` appends.
- Queue list rows: `{name} · {qty} {unit}` + price emerald. Empty: "Snap items above to build a multi-item batch".
- CTA `Add {n} Items to {pantry}` (disabled + opacity .45 when empty) → `commitScanQueue()`; boughtBy you; toast `Added {n} scanned items to pantry`.

### 3.7 Cooked Dishes drawer (`openCookedDrawer`)
- Title "Cooked Dishes", sub "Post to pantry or finalize splits anytime", close.
- List (max-h-65vh): card per dish — title, status badge `Pending` (amber) / `Split ✓` (emerald); meta `{dateLabel} · {servings} servings · ₹{totalCost}`.
  - Button `Post to Pantry` (lucide `package-plus`, secondary) / `In Pantry` (lucide `check`, emerald-50) → `postDishToPantry` (toast `Already posted to pantry` if posted, else `Posted "{title}" to {activePantry}`).
  - Button `Finalize Split` / `Edit Split` (primary) → `openFinalizeDishModal`.
- Empty: "No cooked dishes yet."

### 3.8 Finalize dish split
- Back `chevron-left` (w-8, → drawer); eyebrow `Draft / Finalize Split` or `Edit Finalized Split`; title dish; close.
- Glass card: `Total Cost ({servings} servings)`, big ₹ total; chip `{usedServings} used`.
- Segmented 4 modes: `Equal`, `Servings`, `Exact ₹`, `%`.
- Member rows (pool = pantry members if >1 else [you, Anu, Manu, Sreehari]): avatar w-7 + name (tap toggles inclusion; can't remove last; unselected opacity-55 slate); selected = emerald-50/50 border-emerald-400/60.
  - Servings mode: `−` / count / `+` steppers (min 1).
  - Exact mode: `₹` + number input w-14.
  - Percent mode: number input w-12 (0–100) + `%`.
  - Right: share `₹x.xx` emerald or `—`.
- Buttons: `Save Draft` (secondary → saves, back to drawer, toast "Split draft saved — finalize anytime") / `Finalize & Split` or `Update Split` (primary).

### 3.9 Settings & Profile (from "R" avatar)
- Title "Settings & Profile" + close.
- Appearance card: "Appearance", sub `Fresh light theme` / `Dark theme`; segmented `Light` (active `bg-[#0F172A] text-white`) / `Dark` (active `bg-emerald-500 text-slate-950`) → `setTheme` (toast `Light mode enabled`/`Dark mode enabled`), reopens modal.
- `Reset Demo Data` button → close + `resetDemoData()` (keeps theme; toast "Demo data restored").

### 3.10 Recipe modal (unreachable)
- Hero h-44 with overlay; close button top-right `bg-white/90`; `{time} min · {kcal} kcal`; title.
- "Ingredients": rows with `check-circle-2` emerald or `alert-circle` rose (missing), name, `ing.amount` (undefined in data — bug).
- "Steps": numbered; if timerMin → button lucide `timer` `Start {n}m timer` → `startQuickTimer('{firstWord} Step {i}', n)`.
- CTA "Cooked! Deduct & Auto-Split" → `markCooked` (uses `ing.useQty||1`; posts expense per non-owned item titled `{item} ({firstWord})`; toast `Cooked! Auto-split ₹x on Spliteco` / `Cooked & updated pantry!`).

### 3.11 Kitchen Timers modal (unreachable)
- Title "Kitchen Timers" + close. Quick-add `+ 3m`, `+ 5m`, `+ 10m`, `+ 15m` (emerald-50) → label `{m}m Timer`.
- Timer rows: label, mm:ss (live via `data-timer-id`, extrabold 2xl emerald); `Pause`/`Start` toggle; delete `trash-2` (rose-50). Empty "No active timers".
- Global ticker: every 1s decrements running timers; at 0 stops and toasts `Timer done: {label}!`. Start toast `Started {m}m timer`.

---

## 4. Business logic

### Data model (`state`, localStorage key `cookpool_shared_v3`)
- `user {id:'u_rahul', name:'Rahul', initials:'R', upi:'rahul@okaxis'}`; `theme`; `activeTab`; `activePantryId` ('g_flat4b'); `cookSubTab` (unused); `selectedRecipeId`; `recipeFilter`; `recipeSearch`; `pantryCategory`; `pantrySearch`; `splitecoSubTab`; `splitecoFilter`.
- `pantries[] {id, name, isPersonal, memberIds[]}` — My Personal Pantry (personal), Flat 4B (4), Munnar Villa (3: you, Anu, Jithin), Office Kitchen (3: you, Manu, Sreehari).
- `members[] {id, name, initials, color}` — You, Anu, Manu, Sreehari, Jithin.
- `pantryItems[] {id, pantryId, name, category, unit(ml|g|pcs|servings), totalQty, remainingQty, price (for totalQty), boughtBy, useByDays, useByLabel, tag?, note?, dishId?}` — 11 seed items (8 in Flat 4B).
- `recipes[] {id, title, source, timeMin, kcal, proteinG, image, ingredients[{name, unit, qty, pantryMatch, isMain?, estPrice}], steps[{text, timerMin?}]}` — 3 recipes (Avocado & Poached Egg Bowl / Smoky Paneer Tikka Rice Bowl / Garlic Herb Salmon & Greens).
- `cookedDishes[] {id, title, pantryId, dateLabel, totalCost, paidBy, status:'pending'|'split', servings, pantryItemId, splitWith[], ingredientsSummary, splitMode?, servingsMap?, exactMap?, pctMap?}`.
- `shoppingList[] {id, name, reason, lastPrice, checked}`.
- `timers[] {id, label, remainingSec, totalSec, running}`.
- `spliteco.expenses[] {id, pantryId, title, dateLabel, total, paidBy, usedBy, shares{memberId:amt}, dishId?}`; `spliteco.settlements[] {id, fromId, toId, amount}`.
- `KITCHEN_CATALOGUE` 28 items `{id, name, category, unit, defaultQty, price, days}` (Dairy & Eggs 6, Produce 8, Grains 5, Proteins 3, Pantry 6).
- Transient: `cookDraft {recipeId, baseMainQty, mainQty, ingredients[+checked], checkedSteps{}}`, `useDraft`, `addDraft`, `scanQueue`, `groupSearch`, `catSearch`.

### Formulas
- **formatINR(n, dec)**: `₹` + `toLocaleString('en-IN')`, 0 or 2 decimals.
- **Recipe match**: ingredients whose `pantryMatch` equals (case-insensitive) a name of an item in active pantry with remaining>0 → have; else missing. `matchPct = round(have/total*100)`.
- **Scale by main ingredient**: q = max(1, input); ratio = q / baseMainQty; main qty = q; others = max(1, round(baseQty*ratio, 1 decimal)). kcal shown = round(kcal*ratio).
- **Est dish cost**: Σ over checked ingredients of `(estPrice||50)/baseQty * qty`.
- **Save to cooked**: requires ≥1 checked qty>0 (toast "Select at least one ingredient"); deducts min(remaining, qty) from matching active-pantry items (no unit conversion); servings = max(1, round(4*ratio)); dish pending, paidBy you, splitWith = active pantry members; ingredientsSummary `{qty} {unit} {name}` joined; closes page, opens drawer, toast `Saved "{title}" ({servings} servings)`.
- **Save recipe customizations**: writes draft ingredients back to recipe; new baseMainQty.
- **Post dish to pantry**: item category `Cooked`, unit `servings`, total = servings, remaining = servings − (split ? min(servings, splitWith.length) : 0), price = totalCost, useBy 2 days ("In 2 days"), tag `Cooked Dish`, note `{n} servings`.
- **Unit conversions** (to base): ml {ml 1, L 1000, tbsp 15, tsp 5, cup 240}; g {g 1, kg 1000, tbsp 15, tsp 5, cup 150}; pcs {pcs 1}.
- **Use item**: baseUsed = min(remaining, amount*factor) (confirm uses max(0.1,…)); remaining = round1(remaining − baseUsed); cost = round2(baseUsed/totalQty*price). If buyer ≠ you and cost>0 → expense `Used {amount} {unit} {name}`, paidBy buyer, usedBy you, shares {you: cost}. If remaining/total < 0.2 and not already in list → shopping item reason "Running low in pantry", lastPrice price, checked.
- **Dish shares**: equal = round2(total/n); servings = total * srv/Σsrv (default srv 1); exact = exactMap value; percent = total*pct/100. Defaults on open: servingsMap 1 each, exactMap total/n, pctMap round1(100/n). No validation that exact/pct sums match.
- **Finalize split**: remove existing expenses with same dishId; for each non-you member with amt>0 add expense `Dish: {title}`, paidBy you, usedBy member. If posted to pantry, set pantry item remaining = total − used servings (servings mode: Σ servingsMap; else member count). status='split'; toast `Finalized split ({mode}) for "{title}"`.
- **Balances**: per non-you member net: expense paid by you → +shares[member]; paid by member → −shares[you]. Settlements: to you from m → −amount; from you to m → +amount. net rounded 2dp. owedToYou = round(Σ positive), youOwe = round(Σ |negative|) (threshold 0.01).
- **Settle**: push settlement (net>0: from member to you; else you to member), amount |net|; toast "Settled balance on Spliteco". "Pay UPI" does not open any UPI intent.
- **Restock**: checked shopping items → new pantry items (catalogue match for category/unit/qty else Pantry/pcs/1), price lastPrice||100, boughtBy you, 7 days; removes checked from list; navigates to Pantry; toast `Stocked {n} items into {pantry}`; none checked → toast "Select items first".
- **New group**: see 3.2. **Reset**: restores DEFAULT_STATE keeping theme.

### Swipe-to-use gesture (pantry rows; skipped if remaining ≤0)
- pointerdown (not on a button) records start, captures pointer.
- Vertical move >10 and > |dx| before lock → abort (lets list scroll; row has `touch-pan-y`).
- Lock when dx>12. While locked: if dx ≤18 → "Cancelled" state (fill 0, pill slate-500 text "Cancelled", measured 0).
- Else ratio = clamp((dx−18)/max(200, width*0.78), 0.05, 1); measured: pcs → max(1, round(ratio*remaining)); totalQty≥500 → max(10, round to 10); else max(5, round to 5); cap at remaining.
- Fill width = ratio%; pill text `Use {q} {unit}` (mine or personal) or `Use {q} {unit} · ₹x.xx`.
- Release: if locked set `__justSwiped` for 140ms (suppresses row tap). If measured>0 apply like Use item (expense only if non-personal and buyer≠you; title `Used {q} {unit} {name}`), low→shopping list, toast `Used {q} {unit} {name}` or `Used {q} {unit} · Split ₹x.xx`. Else animate fill back (0.22s).

### Persistence
- `saveState()` → localStorage JSON after mutations; `loadState()` validates `pantryItems` and `spliteco` present else defaults. cookDraft not persisted (selectedRecipeId persisted, but page requires cookDraft so reload shows list).

---

## 5. Flat checklist

1. [Global] Manrope + Plus Jakarta Sans fonts, heading letter-spacing
2. [Global] Light/dark theme via html.dark, persisted
3. [Global] Body radial gradient bg (light/dark)
4. [Global] Phone frame max 412px, 844px tall at sm, 36px radius, ring + shadow
5. [Global] .cookpool-canvas gradient (light/dark)
6. [Global] .glass-card style (light/dark)
7. [Global] screen-enter animation on every screen
8. [Global] stagger-item row animation with --i delay 28ms
9. [Global] pressable scale(0.96) press state
10. [Global] no-scrollbar scroll areas
11. [Global] Toast pill with emerald dot, 1.7s, single instance
12. [Global] Bottom sheet modal with backdrop blur, sheetUp/sheetDown
13. [Global] Drag handle bar
14. [Global] Swipe-down-to-close (>85px), spring back, ignores inputs
15. [Global] Backdrop tap closes
16. [Global] Lucide icons
17. [Nav] 4-tab bottom bar: Cook/utensils, Pantry/package, Shop/shopping-bag, Spliteco/split
18. [Nav] Active tab emerald-600/400, inactive slate-400
19. [Nav] Translucent blurred nav background + top border
20. [Nav] navigate() scrolls content to top; default tab Pantry
21. [Pantry] Group selector button (map-pin tile, name, chevron-down)
22. [Pantry] Subline "Personal · Private" / "{n} members" · "{n} items"
23. [Pantry] Scan button (scan-line)
24. [Pantry] Add button (plus, primary)
25. [Pantry] Search input "Search pantry items or who bought..."
26. [Pantry] Search clear (x) button
27. [Pantry] Search across name/buyer/category/tag/note
28. [Pantry] Category chips All/Low(n)/Produce/Dairy & Eggs/Grains/Proteins/Pantry
29. [Pantry] Swipe hint row (move-horizontal)
30. [Pantry] Rounded white list sheet, internal scroll
31. [Pantry] Sort by useByDays ascending
32. [Pantry] Row icon tile via getItemIcon mapping (11 rules)
33. [Pantry] Row name + tag chip
34. [Pantry] Low red dot (<25%)
35. [Pantry] Meta: buyer (You/name) · price · useBy (rose if ≤1 day) · italic note
36. [Pantry] Personal pantry meta hides buyer
37. [Pantry] Remaining qty + progress bar (emerald/rose)
38. [Pantry] Use button per row
39. [Pantry] Row tap opens Use modal (suppressed after swipe)
40. [Pantry] Swipe-right fill overlay + live pill
41. [Pantry] Swipe quantity snapping (pcs/10/5)
42. [Pantry] Swipe pill cost text for others' items
43. [Pantry] Swipe-back "Cancelled" state
44. [Pantry] Vertical scroll not hijacked by swipe
45. [Pantry] Swipe commit: deduct, expense, low→shopping, toast
46. [Pantry] Empty state "No items here yet"
47. [GroupSheet] Title "Select a Kitchen Group" + close
48. [GroupSheet] Search "Search for your flat, villa, or office..."
49. [GroupSheet] Pantry rows with users/home icon, members/items sub
50. [GroupSheet] Active row emerald border + check-circle-2
51. [GroupSheet] Select pantry → close + rerender
52. [GroupSheet] Dashed "Add New Kitchen Group"
53. [NewGroup] Name input + "Create Kitchen Group"; validation toast
54. [UseSheet] Eyebrow owner + remaining; title "Use {name}"
55. [UseSheet] 4 unit-specific preset buttons with active state
56. [UseSheet] Amount input (live preview update)
57. [UseSheet] Measurement select (unit conversions)
58. [UseSheet] Auto-Split preview glass card (base used, cost, owed to)
59. [UseSheet] CTA "Use from Pantry" / "Use & Auto-Split ₹x"
60. [UseSheet] Confirm logic + toasts
61. [Catalogue] "Pick Kitchen Item" + "Adding to {pantry}"
62. [Catalogue] Search "Search 28+ kitchen staples..."
63. [Catalogue] 28-item list rows with icon, category · ~qty unit, chevron
64. [Catalogue] Not-in-catalogue "Configure \"{q}\"" fallback
65. [CatConfig] Back arrow-left, eyebrow, item title
66. [CatConfig] Quantity / Unit(ml,L,g,kg,pcs) / Price fields
67. [CatConfig] Bought-by select (shared pantries only)
68. [CatConfig] Tag chips Breakfast/Dinner/Urgent/Organic/Shared toggle
69. [CatConfig] Note input
70. [CatConfig] "Add to {pantry}" with L/kg normalization
71. [Scan] Fixed 500px sheet, eyebrow + dynamic title
72. [Scan] Receipt OCR | Multi-Photo segmented tabs
73. [Scan] Dark viewport + animated scan line
74. [Scan] Receipt mock: "Receipt Detected · 4 Items", "Total ₹934"
75. [Scan] Multi-photo snap buttons + Tomatoes/+ Eggs/+ Coffee with count
76. [Scan] Queue list rows + empty text
77. [Scan] "Add {n} Items to {pantry}" (disabled when 0)
78. [Cook] Header chef-hat tile, "Cookpool", pantry name
79. [Cook] "Cooked (n)" button opens drawer
80. [Cook] "R" avatar opens Settings
81. [Cook] Recipe search
82. [Cook] Filter chips All recipes / Ready now (0 missing) / Under 20m
83. [Cook] Recipes sorted by missing count
84. [Cook] Recipe card image + gradient
85. [Cook] Missing badge (emerald "✓ 0 missing · Cook now" / "{n} missing")
86. [Cook] Time chip
87. [Cook] Source · match% eyebrow + title
88. [Cook] Footer kcal · protein + "Open & Scale"
89. [CookPage] Sticky bar: back, title, Save
90. [CookPage] Hero with scaled kcal and est cost chip
91. [CookPage] Main ingredient ratio card: −, input, unit, +
92. [CookPage] 0.5x/1x/1.5x/2x presets with active state
93. [CookPage] Ingredients (x/y) list with checkboxes
94. [CookPage] Per-ingredient qty input (main rescales)
95. [CookPage] Unchecked ingredient dimmed
96. [CookPage] Steps with number badges, tap to strike-through
97. [CookPage] "Cooked! Save (₹x)" CTA → cooked list + drawer
98. [CookPage] Save tweaks toast
99. [Drawer] "Cooked Dishes" header + subtitle + close
100. [Drawer] Dish card: title, Pending/Split ✓ badge, meta line
101. [Drawer] Post to Pantry / In Pantry button
102. [Drawer] Finalize Split / Edit Split button
103. [Drawer] Empty "No cooked dishes yet."
104. [Finalize] Back to drawer, eyebrow, title, close
105. [Finalize] Total cost glass card + "{n} used" chip
106. [Finalize] Mode segmented Equal / Servings / Exact ₹ / %
107. [Finalize] Member rows toggle include (min 1)
108. [Finalize] Servings steppers
109. [Finalize] Exact ₹ input
110. [Finalize] Percent input
111. [Finalize] Per-member computed share
112. [Finalize] Save Draft
113. [Finalize] Finalize & Split / Update Split → expenses + pantry servings sync
114. [Shop] Header "Shopping List" + subtitle + "+ Item"
115. [Shop] Restock & Share glass card with count and total
116. [Shop] "Bought & Stock" button → pantry + navigate
117. [Shop] Checkbox rows with reason + last price, tap toggles
118. [Shop] Auto-added low items from use/swipe
119. [Spliteco] Header + "Auto-Synced" badge + subtitle
120. [Spliteco] Owed to you / You owe stat cards
121. [Spliteco] Balances (n) | Activity (n) segmented
122. [Spliteco] Balance rows: avatar, name, Settled/Owes you/You owe
123. [Spliteco] Got it / Pay UPI settle buttons, ✓ when settled
124. [Spliteco] Activity filter chips All activity / You used / Others used
125. [Spliteco] Date-grouped activity headers
126. [Spliteco] Activity row: avatar, title, "{user} used · Paid by {payer}", signed colored amount
127. [Spliteco] Empty "No matching activity"
128. [Settings] "Settings & Profile" header
129. [Settings] Appearance Light/Dark segmented + toast
130. [Settings] Reset Demo Data
131. [RecipeModal] (unreachable) hero, ingredient have/missing icons, step timer buttons, "Cooked! Deduct & Auto-Split"
132. [Timers] (unreachable) Kitchen Timers modal: +3/5/10/15m, live mm:ss, Pause/Start, delete
133. [Timers] Global 1s ticker + "Timer done: {label}!" toast
134. [Data] localStorage persistence key cookpool_shared_v3 + validation
135. [Data] Seed data (pantries, members, 11 items, 3 recipes, 1 dish, 2 shopping, 1 timer, 7 expenses)
136. [Data] 28-item kitchen catalogue
137. [Logic] Balance computation incl. settlements
138. [Logic] Recipe match % and ready filter
139. [Logic] INR formatting en-IN
