# Implementation plan

Order: SX1 → SX2 → SX3 → SX4 → SX5 → SX6. SX1 and SX4 need nothing from
SplitEco: SX1 can start as soon as this spec lands, and SX4 can be built
alongside SX2 and SX3. Gates on SplitEco: SX2 needs HB1, SX3 and SX6 need
HB2, and SX5 needs HB3.

## SX0 — Spec (SX-1)
- **Done when** specs/epics/cookpool-on-spliteco and tasks/SX-1..SX-7 are on main.

## SX1 — Clean-up (SX-2)
- **Done when** the Tripeco and Spliteco apps, spliteco-ui, their facades, MCP tools, bindings and component entries are deleted;
  the ledger, settle up, Money pages, receipt scan and odometer code are deleted and migration 630 drops their tables;
  the cooking AI routes answer 404 with their buttons hidden and no Anthropic key is configured;
  sign-in, kitchens, cooking, dishes, pantry and You still work on stage.

## SX2 — Continue with SplitEco (SX-3)
- **Done when** the stage login has only Continue with SplitEco and it signs you in;
  SplitEco tokens are stored encrypted server-side; disconnecting in SplitEco ends the session;
  the Google, magic-link and passkey code paths are deleted.

## SX3 — Kitchens are SplitEco groups (SX-4)
- **Done when** Import and Create new both work on stage; the created group is plain in SplitEco;
  members and roles come from SplitEco; adding or removing someone in Cookpool changes the SplitEco group.

## SX4 — The live kitchen (SX-5)
- **Done when** a KitchenHub Durable Object fans out kitchen events to open screens within two seconds;
  push and inbox send the six Cookpool events with per-event preferences; no money events are sent.

## SX5 — Finalized bills go to SplitEco (SX-6)
- **Done when** closing a run (or 12 hours idle) posts one finalized itemized expense after the undo window;
  retries never duplicate it; Cookpool edits update it; a SplitEco edit marks it Changed in SplitEco.

## SX6 — Balances and scanning from SplitEco (SX-7)
- **Done when** each kitchen shows SplitEco balances with Open in SplitEco, and receipt scan goes through SplitEco.
