# Risks and Open Questions — Cookpool Clay Kitchen (CK)

| # | Risk / Question | Mitigation / Default |
|---|---|---|
| 1 | **Existing KS unit tests assert emerald classes or 4-tab nav** | Update tests alongside CK1 (`CK-2`) to assert the new 5-tab model (`Cook`, `Pantry`, `Activity`, `SplitEco` + center `Add/Capture`) and Mud & Clay tokens rather than deleting coverage. |
| 2 | **Browser camera permissions on desktop / HTTP** | `/add` viewfinder attempts `getUserMedia` only when supported and falls back gracefully to file/photo upload + quick detection capture so the viewfinder and Capture button always work cleanly in local dev and browsers without a webcam. |
| 3 | **Deleting / undoing historical activity entries** | Cookpool's `kitchen-worker` supports reversing/undoing eligible transactions; entries that cannot be reversed server-side (e.g., finalized SplitEco expenses past the undo window) show a clear toast explaining why while eligible entries reverse cleanly. |
| 4 | **Next.js bundle budget (`scripts/bundle-budget.mjs`)** | Keep `/add` and `/activity` pure-logic modules small and reuse existing `lucide-react` icons and `Ks*` primitives; verify `pnpm build` (including bundle budget) locally before opening PRs. |
| 5 | **Desktop layout parity** | Keep the existing desktop top bar + left rail (`DesktopRail`) updated to the Mud & Clay palette and 5-destination links (`Cook`, `Pantry`, `Add`, `Activity`, `SplitEco`, plus `Shop`), while mobile (`< md`) renders the exact 5-slot floating-center bottom bar. |
