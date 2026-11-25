# Field vitals (cookpool-native NV-3)

Real phones report how Cookpool feels. The browser (`src/lib/vitals.ts`, mounted once in `src/app/providers.tsx`) collects:

| Metric | What it is | Budget (epic design) |
|---|---|---|
| `LCP` | largest paint after a launch | ≤ 2.5 s p75 |
| `INP` | slowest tap-to-paint in a visit | ≤ 200 ms p75 |
| `CLS` | layout shift | ≤ 0.05 |
| `FCP`, `TTFB` | first paint, first byte | context only |
| `launch-painted` | navigation → page shows data (canvas page up, no skeleton); `launch` = `warm` when the service worker served it | warm ≤ 400 ms |
| `tab-switch` | tap on a tab → that tab painted with data | ≤ 300 ms |

It sends them with `sendBeacon` when the page is hidden, to `POST /api/v1/vitals`. The console Worker answers that itself (`src/worker/vitals.mjs`; api-edge never sees it) and writes one Workers Analytics Engine point per metric to `cookpool_vitals_stage` / `cookpool_vitals_prod`. Dev and local have no dataset: points are accepted and dropped.

**Nothing personal is sent:** no token, account, IP or user agent. Routes are shapes (`/groups/[id]/expense`; dynamic segments from the `src/app` tree become `[id]`, so an item's name never leaves the phone); the labels come from closed lists.

## The columns

| Column | Holds |
|---|---|
| `index1`, `blob1` | metric name |
| `blob2` | route shape |
| `blob3` | web-vitals rating (`good` / `needs-improvement` / `poor`; empty for our marks) |
| `blob4` | `ios` / `android` / `desktop` / `other` |
| `blob5` | `installed` / `browser` |
| `blob6` | `4g` / `3g` / `2g` / `slow-2g` / `unknown` (Chromium only) |
| `blob7` | `cold` / `warm` for `launch-painted` |
| `double1` | value (ms; CLS unitless) |

## Reading it

With an API token that has **Account Analytics: Read**, query the SQL API (`POST https://api.cloudflare.com/client/v4/accounts/<account>/analytics_engine/sql`):

```sql
-- p75 per metric and route, phones only, last 7 days
SELECT blob1 AS metric, blob2 AS route, blob4 AS device,
       quantileWeighted(0.75)(double1, _sample_interval) AS p75,
       sum(_sample_interval) AS n
FROM cookpool_vitals_stage
WHERE timestamp > NOW() - INTERVAL '7' DAY AND blob4 IN ('ios', 'android')
GROUP BY metric, route, device
HAVING n >= 20
ORDER BY metric, n DESC
```

```sql
-- the NV-4 budget: warm launches painting data
SELECT blob4 AS device, quantileWeighted(0.75)(double1, _sample_interval) AS p75_ms, sum(_sample_interval) AS n
FROM cookpool_vitals_stage
WHERE blob1 = 'launch-painted' AND blob7 = 'warm' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY device
```

Swap `cookpool_vitals_prod` for prod once CV-18 has switched it. The numbers go into `specs/epics/cookpool-native/IMPLEMENTATION-STATUS.md` (Budgets, Baseline column).
