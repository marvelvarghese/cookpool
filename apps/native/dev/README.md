# Local server for the native app

Runs CookPool's own Workers on this machine, for the Android app and its
tests. Nothing here talks to stage or prod.

```
pnpm install --frozen-lockfile              # once
node apps/native/dev/local-api.mjs          # the API on http://127.0.0.1:8788
node apps/native/dev/seed.mjs               # in another terminal: the sample kitchen
```

`local-api.mjs --reset` wipes the local data first; seed again after it.
The database, the made-up keys and the generated Worker configs are in
`apps/native/dev/.local/`, which git ignores. `PORT` and `STAND_IN_PORT` move
the two ports.

## Signing in as a test person

CookPool only signs people in with SplitEco. `spliteco-stand-in.mjs`, started
by `local-api.mjs` on port 8789, plays SplitEco for six made-up people:
`nila`, `dev`, `meera`, `asha`, `ben`, `anu`. It runs CookPool's real sign-in
from start to callback, so no server code is changed or skipped.

A debug build calls, from the emulator:

```
GET http://10.0.2.2:8789/dev/people                  → { "people": [{ "key", "name" }] }
GET http://10.0.2.2:8789/dev/session?person=nila     → { "token", "tokenType", "expiresAt" }
```

and then uses `http://10.0.2.2:8788` with `Authorization: Bearer <token>`, and
`GET /v1/auth/session` for who that is. The same session is handed out until
it is signed out; `&fresh=1` makes a new one. Both are plain HTTP, so the debug
build must allow cleartext to `10.0.2.2`; a release build must have none of this.

The browser sign-in works too, with a page to pick the person. SplitEco's
address here is `127.0.0.1`, so an emulator needs
`adb -s <serial> reverse` for both ports.

## What the stand-in does for the rest

- Groups, members, bills, balances and UPI IDs, kept in `.local/spliteco.json`.
- Reading a bill: any JPEG or WebP gives the same five lines. No AI is called.
- `GET http://127.0.0.1:8789/dev/down?on=1` makes SplitEco unreachable (`on=0`
  ends it), to see the app without it.
- Bills reach it 10 minutes after they close, as in production; the kitchen's
  every-minute schedule runs while `local-api.mjs` does.
