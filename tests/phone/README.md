# Phone harness (cookpool-native NV-2)

Drives a deployed Cookpool on an emulated **iPhone 15 (WebKit)** and **Pixel 7 (Chromium, 4× CPU, 4G)** through five journeys and reports what a hand feels: launch to painted data, tap to next paint, and the longest frame while things move. Budgets are in `specs/epics/cookpool-native/design.md`.

It sits outside the pnpm workspace with its own `package-lock.json`, so Playwright never joins the apps' dependency tree (Next peers on it). From `tests/phone`:

```bash
npm ci && npm run phone:install   # once
PHONE_TOKEN=… npm run phone
npm run phone:report
```

- `PHONE_BASE_URL` — the app; default `https://stage.cookpool.store`.
- `PHONE_TOKEN` — a stage **test account's** session token (never a real person's). Without it only the signed-out launch runs; the rest skip and say why. In CI it is the `PHONE_TOKEN` repository secret.

Journeys stop before saving anything, so they can run after every merge without filling the test account. Traces (`playwright-report/`) open with `npx playwright show-trace`.

It runs in `.github/workflows/phone.yml`: after CI finishes on main (stage is deployed), every morning, on demand, and on pull requests that change this harness. It is advisory until NV-16 makes it required.
