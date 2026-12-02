# Implementation status

| # | Milestone | Task | State | PR |
|---|---|---|---|---|
| SX0 | Spec | SX-1 | Done | #295 |
| SX1 | Clean-up | SX-2 | Done | #296 |
| SX2 | Continue with SplitEco | SX-3 | Done | #298 |
| SX3 | Kitchens are SplitEco groups | SX-4 | Done | #299 |
| SX4 | The live kitchen | SX-5 | Done | #297 |
| SX5 | Finalized bills go to SplitEco | SX-6 | Done | #300 |
| SX6 | Balances and scanning from SplitEco | SX-7 | In review | SX-7's PR |

## As built

- **SX-2 (#296).** Tripeco, the in-repo Spliteco and spliteco-ui are deleted
  with their facades, MCP tools and bindings. Cookpool's ledger screens,
  settle up, Money pages, receipt scan and odometer are gone; migration 630
  drops their tables. The cooking AI routes answer 404 unless `COOKING_AI`
  is `on` (it is unset everywhere), and no `ANTHROPIC_API_KEY` is configured.
- **SX-3 (#298).** Continue with SplitEco is the only sign-in (code + PKCE
  through identity-worker). SplitEco tokens stay server-side, encrypted;
  kitchen-worker gets one from identity-worker's
  `POST /v1/internal/spliteco/token`. A 401 from SplitEco ends the session.
- **SX-4 (#299).** A kitchen is a SplitEco group (`kitchen_spliteco_groups`).
  Start a kitchen imports or creates one; members and roles are read from
  SplitEco on each request (`kitchen-worker/src/kitchen-groups.ts`).
- **SX-5 (#297).** A `KitchenHub` Durable Object per kitchen fans kitchen
  events out to open screens; notifications-worker pushes Cookpool's own
  events (cook started, dish ready, you used X, claim needed, about to
  finalize, sent to SplitEco). No money events are sent.
- **SX-6 (#300).** Closing a dish or grocery run (or 12 hours idle) posts one
  finalized itemized expense after a 10-minute undo window (`kitchen_runs`,
  migration 660), with an idempotency key; Cookpool edits PATCH it; an edit
  made in SplitEco marks the run "Changed in SplitEco". The dish shows the
  run's card.
- **SX-7.**
  - Balances: `GET /v1/organizations/{org}/kitchen/spliteco/balances` reads
    SplitEco's `GET …/groups/{id}/balances` as the caller and answers what
    they owe, what they are owed, who with, everyone's net, and an Open in
    SplitEco link. The kitchen's page shows it as a Balances card where Money
    used to be, or "Can't reach SplitEco" when SplitEco does not answer.
    There is no settle up in Cookpool.
  - Receipt scan: `POST /v1/kitchen/me/ai/receipt` is back, outside the
    `COOKING_AI` switch. kitchen-worker sends the photo to SplitEco's
    `POST …/splits/scan` with the person's token and matches the items to
    pantry foods with the pre-SX-2 matcher (`receipt-match.ts`, restored).
    Cookpool still has no AI key; the rest of the cooking AI stays off.
  - Links: kitchen-worker's `SPLITECO_APP_URL` is `https://stage.spliteco.app`
    on stage and `https://spliteco.app` on prod, and the console carries the
    same per environment (`CONSOLE_SPLITECO_APP_URLS`). Open in SplitEco goes
    to SplitEco's group deep link, `/orgs/{orgSlug}/splits?group={id}`.
  - The dish screen's money (total, each person's amount, leftovers) is what
    SX-6 sends: what the cook brought plus extras.
  - SX-4's leftover join screens are removed: `/join/{code}`, the login
    page's join preview and the canvas "Enter a code" button.
  - A PATCH whose answer was lost is no longer "Changed in SplitEco": when
    the expense's `updatedBy` is the run starter's SplitEco sub and its
    amount, payers and shares equal what Cookpool sends, it is adopted as
    Cookpool's own write.

## Departures from design.md

- **Roles (§2).** SplitEco's `member` maps to the policy role `builder`, and
  `admin` to `admin`. There is no owner in a kitchen any more.
- **Grocery runs (§5).** A grocery run's expense is shared equally across
  the kitchen's whole roster, not by who used what.
- **Dishes (§5).** A dish charges only what the cook brought (their own
  ingredients) plus extras. Ingredients taken from a group's pantry are not
  charged again, since they are already in that group's groceries.
- **Money rows (§0).** `kitchen_txns` money rows are still written and kept
  internally (pantry use and the dish split). No screen shows them as a
  ledger and nothing reads them as balances.
- **Notifications (§4).** Cookpool's live push kinds are on by default
  (`PUSH_DEFAULT_ON_KINDS`); a person turns each off under You →
  Notifications.
- **Inbox (§4).** There is no in-app inbox list. The "inbox" is
  notifications-worker's recorded row for every note (push only, its email
  suppressed) plus Home's claim cards.
- SX-5: "dish ready" is the existing `kitchen.dish_posted` kind (its push
  already says "… is ready to claim"), not a new one.
- SX-5: `POST …/kitchen/cooks` ("I started cooking") exists with its event
  and push, but no screen calls it yet: a cooking session does not know its
  kitchen until the dish is posted.
- SX-7: SplitEco has no deep link to one expense, so a sent run's Open in
  SplitEco opens its kitchen's group there.
- SX-7: SplitEco's `/scan` says neither whether a line is food nor its unit,
  so every item is read as food, and an amount printed in its name ("1kg",
  "500 ml") is its quantity, else pieces.

## SX-8 — an outdated app copy still signs in (as built)

Found on 2026-12-02: a phone with an older saved copy of Cookpool reached
`/v1/auth/oauth/spliteco/start` without a usable `return_to` and was shown raw
JSON. Clearing site data fixed it for the owner; this makes it unnecessary.
- `sw-client.ts` `updatesSilently`: on `/login` (not `?step=`), a waiting
  build takes over at once, when nothing is in flight and the app is online.
- identity-worker start: a browser navigation (`Sec-Fetch-Mode: navigate`)
  with no allow-listed `return_to` is sent to the first allow-listed console
  origin's `/auth/callback#error=app_outdated`, whose copy says Cookpool
  updated and to try again. Other callers still get 422.
