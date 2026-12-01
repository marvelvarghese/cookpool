# Design: Cookpool on SplitEco

## The model

```
 SplitEco (hub)                          Cookpool
 ──────────────                          ────────
 OIDC sign-in ─────────────────────────▶ session (SplitEco sub + app token, server-side)
 groups, members ◀──import / create─────  kitchen { id, splitEcoGroupId }
 /scan (AI) ◀───────────receipt photo───  grocery run
                                          cook / grocery in progress: dishes, items,
                                          who used what  ──▶ kitchen live hub (WebSocket)
                                                           ──▶ push + inbox (notifications-worker)
 finalized itemized expense ◀──done─────  run closed → one expense {source: cookpool, sourceRef}
 balances, settle up, money notifications ──read──▶ Cookpool shows balances + Open in SplitEco
```

## Decisions

**§0 Clean-up first.** Before anything new, SX1 deletes tripeco-web,
tripeco-worker, spliteco-web, spliteco-worker and packages/spliteco-ui, with
their api-edge facades, MCP tools, service bindings and component entries.
It also deletes Cookpool's money: the ledger (`ledger.ts`, `split.ts`,
`split-later.ts`, kitchen transactions and flags), settle up, the Money pages,
receipt scanning and the odometer task. Migration 630 drops the Spliteco
ledger, settle-up, live-split, assistant and Tripeco tables (530–560, 610)
with no conversion. The cooking AI (stove help, recipe drafts and photos,
uses, transcription) is switched off: its routes answer 404, its buttons are
hidden, and `ANTHROPIC_API_KEY` is removed from Cookpool. The code stays so it
can be turned back on later. Between SX1 and SX5 Cookpool has no money at all,
which is fine because it is unreleased.
*Why (owner):* Tripeco and in-repo Spliteco are no longer needed, and the
cooking AI is paused for now.

**§1 Sign-in is SplitEco's.** Cookpool's login page has one button. api-edge
runs the code + PKCE flow against SplitEco (HB1), keys the Cookpool user on
the id token's `sub`, and keeps the app and refresh tokens server-side,
encrypted, never in the browser. The Cookpool session cookie works as today.
Google sign-in, magic links and passkeys in Cookpool's identity-worker are
deleted. A 401 from SplitEco, which means the person disconnected Cookpool,
ends the Cookpool session.
*Why:* one account; the browser never holds a SplitEco token.

**§2 A kitchen is a SplitEco group.** `kitchens` gets `spliteco_group_id`
(unique). Start a kitchen offers Import (lists your SplitEco groups) or Create
new (`POST /groups` through the app token). Membership and roles are read from
SplitEco on each request (cached per request, like roster-client today):
SplitEco admin → kitchen admin, member → member. Cookpool's membership orgs for
kitchens, invites and roles go; adding people in Cookpool calls SplitEco.
*Why:* one list of people (owner: Cookpool only manages SplitEco groups).

**§3 Who used what stays in Cookpool until the run is done.** Cooks, dishes,
servings, claims, grocery items and stock are Cookpool's, unchanged. Nothing
reaches SplitEco while a run is open.
*Why (owner):* SplitEco only ever sees finished, real costs.

**§4 Cookpool's live layer.** Two parts:
- **Live screens.** A Durable Object per kitchen (`KitchenHub`) holds the open
  WebSockets of everyone viewing it. Every kitchen write (claim, dish added,
  served, cook closed, grocery item) publishes a small event, and screens
  patch themselves. A reconnect re-reads the screen, so there is no replay log.
- **Notifications.** notifications-worker's existing web push and inbox carry
  Cookpool's own events: cook started, dish ready, you used X, someone needs
  you to claim, about to finalize (with an undo window), and sent to SplitEco.
  Each event has a preference toggle. Money events (you owe, settled,
  reminders) are SplitEco's and are never sent by Cookpool.
*Why:* the in-progress part is Cookpool-only now, so Cookpool must make it
feel live.

**§5 Finalizing.** A cook or grocery run is closed by its starter, or
automatically 12 hours after the last change. After a 10-minute undo window,
Cookpool posts one finalized `itemized` expense: items from the dishes or
groceries, shares from the claims (largest-remainder rounding), payer from the
run, `sourceRef` = run id, plus an idempotency key. Edits in Cookpool update
the same expense. If SplitEco reports the expense was edited there (its
`updatedAt` and `updatedBy` differ from Cookpool's last write), Cookpool marks
the run "Changed in SplitEco" and stops writing to it.
*Why:* one expense per run, safe to retry, never overwrites a person's edit.

**§6 Balances and scanning come from SplitEco.** The kitchen shows its
balances from `GET /groups/{id}/balances` with an Open in SplitEco link; there
is no settle up in Cookpool. Receipt scanning on a grocery run calls
SplitEco's `/scan` with the app token.

## Alternatives rejected
- **Open splits in SplitEco, updated live.** Owner chose finalized-only.
- **Mirror SplitEco groups into Cookpool's membership.** Two lists drift;
  reading through the API keeps one.
- **Polling for live screens.** Slower and costs more requests than one hub
  per kitchen.
- **Keep Cookpool's ledger as a cache of SplitEco.** Two ledgers would
  disagree; Cookpool just reads balances.
- **Move Tripeco onto SplitEco.** The owner no longer needs Tripeco; it is deleted.

## Conflicts with epics in flight
- **cookpool-masala (TM, planning):** its one-screen bill, Splitwise-style
  settle up and groups with roles are replaced by §5–§6 and §2. Its Kitchen,
  cooking, dish and You screens stay; its AI-driven pieces wait until the
  cooking AI is switched back on. TM's money tasks should be dropped when
  this lands.
- **money-native (MY, started):** the Money pages it restyles and the shared
  `spliteco-ui` package are removed in SX1; MY should be closed.
