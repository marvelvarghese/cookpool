# cookpool-steady — design

## 1. Problem

In the new frame (`apps/web-console-next/src/app/(kitchen)/layout.tsx`), the entire document scrolls:

1. `<main>` has no fixed height and no `overflow-y-auto`, so every screen's header scrolls away with its list or grid.
2. Each tab draws its own header inside `<main>` (Home: avatar + greeting + balance pill; Kitchen: `PantrySwitcher` + shopping list; Money: `MoneyHeader` + `MoneySwitch`; You: centred avatar). Switching between Home and Kitchen cross-fades two different headers, making the top of the screen jump.
3. Spacing and element sizes are roomy on a 390×844 phone (26 px titles, 22 px section gaps, 64–72 px rows, 70 px Home tiles, 104 px Kitchen tiles, 68 px tab bar), forcing unnecessary scrolling on Kitchen, Home, Money and You.

## 2. Decisions

### Decision 1 — `<main>` is the single scroller (rejected: `position: sticky` on document scroll)

In the new frame (`newFrame()`), the kitchen layout becomes an `h-dvh overflow-hidden` shell:

- Desktop (`min-[900px]`): left `KitchenSidebar` (`h-dvh`) beside a right `flex min-w-0 flex-1 flex-col overflow-hidden` column.
- Phone (`< 900px`): a full-height `flex h-dvh flex-col overflow-hidden` column.
- Inside that column, the **shared `TabHeader`** renders at the top (`shrink-0`) for tab roots (`/home`, `/pantry`, `/money`, `/money/people`, `/you`), and `<main id="kitchen-main">` is `min-h-0 flex-1 overflow-y-auto overscroll-contain`.
- Pushed screens (item, recipe, shopping list, cook, person, manage group) render no `TabHeader`; their own `<header>` is sticky at `top-0` of `<main>` with an opaque `bg-background` surface so their Back control and title stay pinned while only the body scrolls beneath them.
- `PullToRefresh`, `EdgeSwipeBack`, `TabSwipe` snapshots (`rememberTab`), `PageTransitions` scroll restoration, and `NewPantry`'s pantry-switch scroll-to-top all read and write `<main>` (`scrollTop`) instead of `window.scrollY`.

**Rejected alternative:** keep `window` as the scroller and add `position: sticky; top: 0` to each page's header. Rejected because (a) in a mobile browser tab the whole document still rubber-bands, pulling the header off the top, and (b) each page keeps its own header instance, so Home ↔ Kitchen transitions still animate/translate the header.

### Decision 2 — One shared `TabHeader` across Home, Kitchen, Money and You

A single component (`src/components/kitchen/tab-header-ui.tsx`) mounted by `(kitchen)/layout.tsx` above `<main>` on tab root routes:

- Marked `data-vt-keep="tab-header"` (`view-transition-name: kp-tab-header` with `animation: none` in `globals.css`) so View Transitions never fade or translate it between tabs.
- **Left side (identical on Home and Kitchen, consistent on Money and You):**
  - Avatar link to `/you` (phone only; hidden at `min-[900px]` where the sidebar has the person row).
  - Shared **Kitchen switcher** (`PantrySwitcher` reading/writing `cookpool.kitchen.view` via a shared `KitchenViewContext` so Home and Kitchen always stay in sync without re-reading localStorage).
  - On `/money` and `/money/people`, the title shows `Money` + `Powered by Spliteco` (or keeps the same compact top bar height), and on `/you` shows the person's name / `You` — same height, same horizontal padding, same alignment, so switching any tab keeps the top bar rock-steady.
- **Right side (tab-specific actions):**
  - Home: `BalancePillLink` (opens Money).
  - Kitchen: `ShoppingListLink` (round button with count badge).
  - Money (Groups): `+ Group` button and Reminders bell.
  - Money (People): Reminders bell.
  - You: profile edit link.
- Home's `NewHome` no longer renders a duplicate `<header>` with greeting/avatar; `NewPantry` no longer renders a duplicate `<header>` with `PantrySwitcher` + `ShoppingListLink`; `MoneyNative` and `MoneyPeople` pass `hideHeader` (or omit `MoneyHeader`'s top bar) so only the pinned `MoneySwitch` sits at the top of Money's content.

### Decision 3 — Money pins its switch and supports `density="compact"` without breaking Spliteco/Tripeco

In `@saas/spliteco-ui`:

- `BOARD` remains untouched and frozen for default (`density="comfortable"`) mode, keeping `tests/spliteco-ui/src/board-parity.test.tsx` 100% green for Spliteco and Tripeco.
- Add `COMPACT_BOARD` (derived density measurements: `padX: 16`, `padTop: 12`, `gapGroups: 12`, `gapPeople: 10`, `gapPerson: 12`, `switch.height: 44`, `net.amountSize: 28`, `groupRow.height: 52`, `addRow.height: 48`, `search.height: 44`, `personRow.height: 56`, `personGroupRow.height: 44`). Every tap target stays ≥ 44 px.
- `GroupsPage`, `PeopleList`, `PersonPage` accept optional `density?: "comfortable" | "compact"` (default `"comfortable"`) and `hideHeader?: boolean` (for `GroupsPage`, when the host shell renders the fixed `TabHeader`) plus `stickyTop?: boolean` (pins the `MoneySwitch` / search / Back header inside the scrollable container so only the list scrolls).
- `MoneyNative`, `MoneyPeople`, `MoneyPerson`, and `ManageGroupView` in Cookpool pass `density="compact"` and `stickyTop`.

### Decision 4 — One compact density scale across Cookpool's new frame

Applied consistently in `apps/web-console-next`:

| Token / Element | Before | After (compact) |
|---|---|---|
| Page horizontal gutter (`--cp-gutter`) | 18 px | 14 px |
| Page top padding | 18 px | 10 px |
| Page title (`K_TITLE`) | 26 px | 22 px |
| Section heading (`K_SECTION`) | 17 px | 15 px |
| Section vertical gap | 22 px (`space-y-[22px]`) | 14 px (`space-y-3.5`) |
| Floating tab bar (`--cp-bar-h` / `--cp-bar-bottom`) | 68 px / 14 px | 60 px / 10 px |
| Home quick-action circles | 70 px (icon 38 px) | 56 px (icon 30 px) |
| Home `NeedsRow` / `UpForGrabs` rows | `min-h-16` / `min-h-[68px]` | `min-h-[52px]` / `min-h-[54px]` |
| Kitchen `CookStrip` | `h-[72px]` | `h-[56px]` |
| Kitchen search bar | `min-h-[52px]` | `min-h-[44px]` |
| Kitchen grid tiles | `max-w-[104px]` (icon 52 px, `gap-y-4`) | `max-w-[84px]` (icon 42 px, `gap-y-2.5`, `mt-2`) |
| You avatar / rows | `h-24 w-24` / `min-h-[54px]` | `h-16 w-16` / `min-h-[46px]` |
| All tap targets | ≥ 44 px | ≥ 44 px (invariant) |
| Input font size on phones | ≥ 16 px | ≥ 16 px (invariant, prevents iOS zoom) |

## 3. Compatibility

- Today's frame (`newFrame() === false`, prod) is completely untouched.
- Desktop (`>= 900px`) keeps the sidebar and two-column Home layout, now with `<main>` as the scroller and the shared `TabHeader` pinned at the top of the main column.
- Reduced motion (`prefers-reduced-motion: reduce`) and keyboard focus rings (`RING`, `FOCUS_CSS`) are preserved.
