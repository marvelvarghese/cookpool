# cookpool-canvas — implementation status

| Milestone | State | PRs |
|---|---|---|
| CV0 — the spec | ✅ done | CV-1 (#238) |
| CV1 — the canvas kit and a quiet frame | 🟡 in progress | CV-2 |
| CV2 — Home | ⬜ |  |
| CV3 — Kitchen | ⬜ |  |
| CV4 — cooking and dishes | ⬜ |  |
| CV5 — money | ⬜ |  |
| CV6 — groups and You | ⬜ |  |
| CV7 — community, stock check, notifications | ⬜ |  |
| CV8 — one UI, then prod | ⬜ |  |

## Departures from design.md

1. **CV-2: the kit's motion is in `components/canvas/canvas.css`, imported by the kitchen layout**, not by the kit module, so tests can render the pieces without a CSS loader. Reduced motion uses the app's global rule.
