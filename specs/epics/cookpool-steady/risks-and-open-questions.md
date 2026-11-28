# cookpool-steady — risks and open questions

| Risk | Mitigation |
|---|---|
| Moving scroll from `window` to `<main>` can break `PullToRefresh`, `PageTransitions` scroll restore, or `TabSwipe` snapshots. | Read/write `document.getElementById("kitchen-main")?.scrollTop` in `PullToRefresh` (`pageScrollTop`), `PageTransitions` (`scroll` listener + restore), and `NewPantry` (`choose`), and unit-test each. |
| `FloatingSlot` inside `GroupsPage` / `PeopleList` uses `position: absolute; inset: 0` with fixed-position expanding buttons; changing scroll containers could clip or misalign it. | Keep `FloatingSlot` outside the inner list or fixed to the viewport (`position: fixed` is already used by `ExpandButton`), and verify `data-slot="floating-button"` z-index rules in `globals.css`. |
| Changing `@saas/spliteco-ui` measurements could break Spliteco or Tripeco board parity. | Keep `BOARD` unchanged as the default (`density="comfortable"`); add `density="compact"` opt-in only for Cookpool. Pin both in `tests/spliteco-ui`. |
| Compact sizing could shrink tap targets below 44 px or input font size below 16 px on iOS. | Keep `min-h-11` (44 px) on every button/row and `max(16px, 1em)` on phone inputs in `globals.css`; assert ≥ 44 px in unit tests. |

## Open questions

None. Plan approved by the owner on 2026-11-26.
