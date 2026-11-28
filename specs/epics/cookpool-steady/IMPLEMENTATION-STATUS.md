# cookpool-steady — implementation status

| Milestone | State | PRs | Notes |
|---|---|---|---|
| SF0 — the spec | ✅ | #292 (`SF-1`) | Epic doc set and `SF-1..SF-3` task contracts (`EP-19`). |
| SF1 — fixed header, only content scrolls | ✅ | `SF-2` | `h-dvh` shell with `<main>` scroller, identical `data-vt-keep="kitchen-header"` switcher on Home and Kitchen, pinned Kitchen header+search, pinned Money header+balance+switch with scrollable list, `PullToRefresh` + `PageTransitions` scroll restore on `<main>`. |
| SF2 — compact density | ✅ | `SF-2` | Unified compact density scale across Home, Kitchen, Money, You, and floating tab bar; all tap targets ≥ 44 px; `NV-5`/`NV-17` JS bundle budgets preserved. |

## Departures from design.md

1. **Zero shared-chunk additions for `NV-5`/`NV-17`.** Rather than importing kitchen hooks into `(kitchen)/layout.tsx`, Home and Kitchen share the exact same kitchen-selector markup with `data-vt-keep="kitchen-header"` (`view-transition-name: kp-kitchen-header`) and sticky positioning inside `<main>`, keeping every tab's JS bundle under its ceiling.
2. **SF1 and SF2 landed together in `SF-2`.** Both milestones touch the same canvas screens (`canvas-home-ui`, `canvas-kitchen-ui`, `canvas-money-ui`, `canvas-you-ui`) and were verified together; `SF-3` remains available for any follow-up density tuning after reviewing stage.
