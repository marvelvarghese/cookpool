# Implementation plan

Order: SX1 → SX2 → SX3 → SX4 → SX5 → SX6. SX3 needs nothing from SplitEco and
can be built in parallel with SX1 and SX2. Gates on SplitEco: SX1 needs HB1,
SX2 and SX5 need HB2, SX4 and SX6 need HB3.

## SX0 — Spec (SX-1)
- **Done when** specs/epics/cookpool-on-spliteco and tasks/SX-1..SX-8 are on main.

## SX1 — Continue with SplitEco (SX-2)
- **Done when** the stage login has only Continue with SplitEco and it signs you in;
  SplitEco tokens are stored encrypted server-side; disconnecting in SplitEco ends the session;
  the Google, magic-link and passkey code paths are deleted.

## SX2 — Kitchens are SplitEco groups (SX-3)
- **Done when** Import and Create new both work on stage; the created group is plain in SplitEco;
  members and roles come from SplitEco; adding or removing someone in Cookpool changes the SplitEco group.

## SX3 — The live kitchen (SX-4)
- **Done when** a KitchenHub Durable Object fans out kitchen events to open screens within two seconds;
  push and inbox send the six Cookpool events with per-event preferences; no money events are sent.

## SX4 — Finalized bills go to SplitEco (SX-5)
- **Done when** closing a run (or 12 hours idle) posts one finalized itemized expense after the undo window;
  retries never duplicate it; Cookpool edits update it; a SplitEco edit marks it Changed in SplitEco.

## SX5 — Money lives in SplitEco (SX-6)
- **Done when** Money shows SplitEco balances with Open in SplitEco; settle up is gone;
  receipt scan goes through SplitEco; migration 630 drops the ledger tables.

## SX6 — In-repo Spliteco retired (SX-7, SX-8)
- **Done when** Tripeco signs in with SplitEco and posts finalized rides into SplitEco groups (SX-7);
  spliteco-web and spliteco-worker, their component entries and spliteco-ui are deleted (SX-8).
