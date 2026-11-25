# cookpool-canvas — implementation status

| Milestone | State | PRs |
|---|---|---|
| CV0 — the spec | ✅ done | CV-1 (#238) |
| CV1 — the canvas kit and a quiet frame | ✅ done | CV-2 (#239), CV-3 |
| CV2 — Home | ⬜ |  |
| CV3 — Kitchen | ⬜ |  |
| CV4 — cooking and dishes | ⬜ |  |
| CV5 — money | ⬜ |  |
| CV6 — groups and You | ⬜ |  |
| CV7 — community, stock check, notifications | ⬜ |  |
| CV8 — one UI, then prod | ⬜ |  |

## Departures from design.md

1. **CV-2: the kit's motion is in `components/canvas/canvas.css`, imported by the kitchen layout**, not by the kit module, so tests can render the pieces without a CSS loader. Reduced motion uses the app's global rule.
2. **CV-3 keeps the floating tab bar's own component** (`tab-bar.tsx` FloatingTabBar, TM-4). It already matches the Main board (66px, radius 24, + a rounded square) and carries the slide-between-tabs gesture the kit's presentational bar lacks. The kit's `CanvasTabBar` was corrected to the board instead. The + menu keeps its line icons on tints, as the board draws them.
3. **CV-3 leaves the cooking session's bar** above the tab bar: the board draws it there, so it is not an overlap.
