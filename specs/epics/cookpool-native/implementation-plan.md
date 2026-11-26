# cookpool-native — implementation plan

Sequencing: NV1 before everything (every later task cites its numbers). NV2 before NV3 (motion is judged on a fast app). NV-12 needs NV-11's offline shell. NV-16 last. CV-17 is still landing on the same kit: rebase on main before each NV PR and keep departure numbers in this epic's own status file.

## NV0 — the spec
- **NV-1** this doc set and the contracts. *Done when:* they are on main.

## NV1 — measured on a phone
- **NV-2 Phone harness.** Playwright with WebKit iPhone 15 and Chromium Pixel 7 profiles (4× CPU, Fast 4G), signed in with the stage test account. Five journeys: cold open → Home; switch all four tabs; Kitchen pick → amount sheet → Log; Paid a bill → save; open a dish and claim. Records a trace per journey (long frames, tap-to-paint). A CI job on PRs touching `apps/web-console-next`, advisory.
  *Done when:* the job runs the five journeys on both profiles and uploads traces; a frame-budget report is in the job summary.
- **NV-3 Field vitals.** `web-vitals` (attribution build) plus two custom marks (warm launch → data painted; tab switch → painted), sent with `sendBeacon` to `/api/v1/vitals` in the web worker and written to a Workers Analytics Engine dataset; a one-page readout in `docs/vitals.md`. Baseline row written into IMPLEMENTATION-STATUS.md.
  *Done when:* stage reports p75 LCP/INP/CLS per route; the baseline is in the status file.

## NV2 — instant
- **NV-4 Paint from cache.** Persist the query cache to IndexedDB per account (`@tanstack/query-persist-client`, buster = build ID, cleared on sign-out and account switch); hydrate before first render; tab roots render cached data with a quiet "Updating" only if it is older than a day.
  *Done when:* NV-2's warm launch shows data in ≤ 400 ms with no skeleton; sign-out leaves no data in IndexedDB.
- **NV-5 Lighter JS.** Bundle report in CI; `cmdk`, `@polar-sh/checkout`, `react-hook-form`/`zod` forms, receipt scan and recipe photo load on demand; `lucide-react` per-icon imports checked; a per-tab-route ceiling enforced.
  *Done when:* tab-route JS is ≥ 25% under the NV-3 baseline and CI fails above the ceiling.
- **NV-6 Stable runtime.** React 19 stable, Next 15 latest patch, OpenNext compatible version; the pages-as-files and SW build steps still pass.
  *Done when:* no RC packages in the lockfile; all suites and NV-2 green on stage.

- **NV-17 A lighter shared kitchen chunk** (added by NV-5, which cut You by 21% but Home, Kitchen and Money by 4% at most). First a module-level report of what the kitchen layout's shared chunk costs (gzip) and who imports each module; then slim it: the SDK client split by domain, data hooks that pull whole engines for one helper, gestures and transitions loaded after the first frame.
  *Done when:* the report is in docs; Home, Kitchen and Money are ≥ 25% under `bundle-budget.json`'s baselines and their ceilings are lowered.

## NV3 — follows the finger
- **NV-7 Drag to close.** `CanvasSheet` and `CanvasPanel` follow the finger from the handle or from content scrolled to top, rubber-band past the top, close on distance or velocity, spring back otherwise; detents for the tall sheets (half / full). Passive listeners until a drag is claimed (#263's rule).
  *Done when:* every canvas sheet/panel drags to close on both NV-2 profiles with no frame over 32 ms.
- **NV-8 One motion language.** Spring and duration tokens in `@saas/spliteco-ui/motion`; a press state (scale 0.97 + tint, ≤ 1 frame) on every kit control and row; interruptible morphs and sheets (a second tap reverses, never queues); list insert/remove motion for Log, To buy ticks and Up for grabs; reduced motion respected.
  *Done when:* every kit control has a press state; NV-2 shows tap-to-paint ≤ 16 ms; a lint rule rejects raw durations outside the tokens.
- **NV-9 Keyboard and forms.** `interactive-widget=resizes-content`; sticky Save sits above the keyboard; every input has the right `inputmode`, `enterkeyhint` and `autocomplete`; amounts use `decimal`; Enter moves to the next field or saves.
  *Done when:* NV-2 on both profiles shows the focused field and Save visible in Paid a bill, amount sheet and Record a payment.

## NV4 — you can feel it
- **NV-10 Haptics.** `haptic('tick'|'success'|'warning'|'error'|'threshold')` in one module; Android vibrate patterns; iOS 18+ via the switch-input haptic; wired to tick, Log, save, error toast, pull-to-refresh threshold and tab change; a "Vibration" switch in You; off under reduced motion.
  *Done when:* the five moments fire on a real Android and iPhone; the switch turns them off; rule tests cover the mapping.

## NV5 — works with no network
- **NV-11 Offline shell.** Precache every new-frame tab route and an offline page; uncached routes show it with Retry; the offline banner becomes the kit's toast line.
  *Done when:* in airplane mode every tab and the last-opened group, person and dish open.
- **NV-12 Outbox.** IndexedDB outbox for log use, tick To buy, add expense, claim a portion, record a settlement; each with a device-minted `Idempotency-Key`; replay on `online`, Background Sync where supported, and app open; rows show a pending mark; a failed replay becomes a Needs you row. Workers accept and dedupe the key where they don't already (kitchen ledger does).
  *Done when:* offline log + tick + expense show pending, sync once online with no duplicates, and NV-2 covers it.
- **NV-13 Quiet updates.** The waiting SW takes over on the next cold launch or when idle on a tab root with no layer or dirty form; no update toast unless the update is critical (kill switch).
  *Done when:* a deploy during an open Paid a bill never reloads it; the next launch runs the new build.

## NV6 — part of the phone
- **NV-14 OS surfaces.** Manifest `share_target` (image → bill scan, text/url → a note on a new expense), shortcuts Scan bill / Paid a bill / Log use, `launch_handler: navigate-existing`, one theme colour per light/dark matching the screen top, refreshed screenshots.
  *Done when:* sharing a photo from Photos/Gallery opens bill scan with it; the three shortcuts show on long press.
- **NV-15 Push, ready.** Notification actions (Claim, Settle up, Open), badge = Needs you count, the opt-in asked after the first shared expense or dish rather than at install. Sending stays off until the owner stores the VAPID secret.
  *Done when:* with the secret on stage, a dish posted by another member arrives with Claim, and the icon badge matches Needs you.

## NV7 — the phone pass
- **NV-16 Phone pass.** NV-2 made required; the budgets table filled from a real iPhone and Android phone on stage; every red row explained or ticketed.
  *Done when:* the table is filled and the harness is a required check.
