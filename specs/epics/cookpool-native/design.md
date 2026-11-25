# cookpool-native — design

## The rule

**"Feels native" is a number measured on a phone.** Every NV task names the budget it moves, and the NV-2 harness or NV-3 field data shows it moved. A change that can't be measured is checked on a real phone and written down in the status file.

## What exists (audit, 2026-11-26, origin/main 9b19a8a3)

- **Installable:** `src/lib/manifest.ts` (standalone, maskable icons, 2 shortcuts, screenshots), 11 iOS splash screens, `apple-mobile-web-app` meta, install rules in `src/lib/install.ts`.
- **Service worker:** hand-written (`src/service-worker/*.mjs`): pages and RSC network-first with 3 s cutoff to the precached build, static cache-first, 26 API reads network-first to a per-account cache, navigation preload, kill switch.
- **Layout:** `viewport-fit=cover`, safe-area insets, `dvh` everywhere, 16px inputs, tap-highlight off, `touch-action: manipulation`, global reduced-motion rule.
- **Motion and gestures:** View Transitions (`src/lib/transitions.ts`) with tab/forward/back/up/swipe styles and shared elements; hand-written pull to refresh, iOS edge swipe back, tab swipe, row swipe actions; `useLayerBack` so the back gesture closes a layer.
- **Data:** TanStack Query v5, `offlineFirst`, 60 s stale, optimistic patches in 31 files; pages served as files (SM-2).
- **Device:** Web Share, `<input capture>`, `navigator.vibrate` in 3 places, Wake Lock in step by step, Web Push (off until a VAPID secret exists), app badge, passkeys.

## What is missing

1. **No measurement.** No browser tests, no Lighthouse, no field vitals. #260–#265 were six rounds of "fix what the owner saw on their phone".
2. **Cold launch shows skeletons.** The query cache lives in memory; only the SW's API cache survives, and it is read per request, after JS boots.
3. **Canvas sheets and panels can't be dragged to close** (only the older Radix sheet can).
4. **Taps give no feedback** on most controls, and none at all on iOS (no Vibration API).
5. **The keyboard** is handled by a JS scroll-into-view; sticky saves can sit under it.
6. **Writes need a network.** Reads fall back to cache; a log, tick or expense offline fails.
7. **No generic offline page**; uncached routes show the browser's error.
8. **The SW update offer** can reload while you are mid-form.
9. **The OS can't share into Cookpool**, shortcuts are 2, `themeColor` (#fff/#000) disagrees with the manifest (#8A4B2A).
10. **React 19 RC in prod** (`19.0.0-rc-66855b96`) on Next 15.0.3.

## Budgets (NV-3 sets the baseline; these are the targets)

| Measure | Target | Where measured |
|---|---|---|
| Warm launch → last data painted | ≤ 400 ms, no skeleton | NV-2 trace, NV-3 field mark |
| Cold launch LCP (mid Android, 4G) | ≤ 2.5 s p75 | NV-3 field |
| INP | ≤ 200 ms p75 every route | NV-3 field |
| CLS | ≤ 0.05 | NV-3 field |
| Tap → visible response | ≤ 1 frame (16 ms) | NV-2 trace |
| Sheet drag, page transition | no frame over 32 ms on a Pixel 7 emulation, 4× CPU throttle | NV-2 trace |
| Tab-route JS (gzip) | baseline −25%, then a CI ceiling | NV-5 report |

## Decisions

1. **Stay a web app.** No Capacitor or native shell in this epic (see alternatives).
2. **Measure before fixing.** NV1 lands first; every later task cites a number from it.
3. **New frame only.** NV changes only what `newFrame()` renders; prod inherits it when CV-18 switches. No prod-only code is touched.
4. **No animation or sheet library.** Drag-to-dismiss, springs and press states extend the hand-written gestures and `@saas/spliteco-ui/motion`; nothing like framer-motion or vaul is added.
5. **Instant from cache.** The query cache is persisted per account to IndexedDB (busted by build ID and on sign-out) and hydrated before first paint; the network refreshes it behind the scenes. Skeletons are only for data you have never seen.
6. **Offline writes go through one outbox.** Only writes that are safe to replay: log use, tick To buy, add an expense, claim a portion, record a settlement. Each carries an `Idempotency-Key` minted on the device; the workers dedupe. Anything else says "You're offline" and keeps the form.
7. **Haptics are best-effort and quiet.** One `haptic(kind)`: `navigator.vibrate` on Android; on iOS 18+ the native switch-input haptic; nothing elsewhere. Off under reduced motion or the You switch.
8. **An update never interrupts.** A new service worker waits and takes over on the next cold launch or when you are idle on a tab root, never with a form or layer open.
9. **Tests stay layered.** Jest rule tables stay the fast gate; the Playwright harness is a separate CI job against stage with a test account, advisory until it is stable for a week, then required.

## Alternatives turned down

- **Wrap it in Capacitor (or a TWA) and ship to the stores.** It would give real iOS haptics and push without install, but it adds store review and a second release train, and it fixes none of the gaps above: the skeletons, the jank and the offline failures are in our web code and would ship inside the wrapper unchanged. Revisit after NV7 if the phone pass shows iOS-only gaps a web app can't close.
- **Adopt framer-motion + vaul.** Faster to write sheets, but about 50 KB more on every tab, and it would fight the existing View Transitions and hand-written gestures that #263 just made passive. One motion system, ours.
- **Fix by feel (more #260-style rounds).** It worked for single bugs, but six rounds in three days shows the cost of having no harness.
