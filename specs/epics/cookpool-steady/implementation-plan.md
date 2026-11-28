# cookpool-steady — implementation plan

## Sequencing

1. **SF-1 (SF0 — the spec):** this doc set and the `SF-1..SF-3` contracts.
2. **SF-2 (SF1 — fixed header, only content scrolls):** `h-dvh` frame, `<main>` scroller, `KitchenViewContext` + shared `TabHeader` (`data-vt-keep="tab-header"`), pinned Money switch and pushed-screen Back headers, gestures (`PullToRefresh`, `TabSwipe`) and scroll restoration updated to `<main>`.
3. **SF-3 (SF2 — compact density):** compact density scale across `apps/web-console-next` new-frame screens and `density="compact"` in `packages/spliteco-ui`.

## SF0 — the spec (`SF-1`)

Done when:
- `specs/epics/cookpool-steady/` contains `README.md`, `design.md`, `implementation-plan.md`, `risks-and-open-questions.md`, and `IMPLEMENTATION-STATUS.md`.
- `tasks/SF-1.TaskContract.yaml`, `tasks/SF-2.TaskContract.yaml`, and `tasks/SF-3.TaskContract.yaml` exist with complete `affects` and `doneWhen` lines (≤ 200 chars each).

## SF1 — fixed header, only content scrolls (`SF-2`)

Done when:
- On a phone, scrolling Kitchen's items leaves the header and the tab bar fixed in place.
- Navigating between Home and Kitchen keeps the shared `TabHeader` stationary (marked `data-vt-keep="tab-header"`), with the same kitchen switcher state on both tabs.
- On Money (Groups and People), the header and Groups | People switch stay pinned while the list scrolls.
- Pull-to-refresh, edge swipe back, tab swipe and Back's scroll restore work against `<main>`'s scroll position.
- Pushed screens (item, recipe, shopping list, person, manage group) keep their Back header pinned while their body scrolls.

## SF2 — compact density (`SF-3`)

Done when:
- On a 390×844 phone, Kitchen fits at least 4 rows of item tiles below the header without scrolling.
- Home fits the quick actions and the first three Needs-you rows without scrolling.
- Money's Groups shows the net total and at least 6 group rows without scrolling.
- Every interactive button and row measures at least 44 px tall, and phone text inputs stay ≥ 16 px.
- `tests/spliteco-ui/src/board-parity.test.tsx` passes unchanged (Spliteco and Tripeco defaults untouched), and `pnpm typecheck`, `pnpm lint`, and `pnpm test` are green.
