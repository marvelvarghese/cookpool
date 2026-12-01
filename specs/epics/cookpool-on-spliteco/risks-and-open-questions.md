# Risks and open questions

## Risks
- **R1 SplitEco is down.** Cookpool still works for cooking; finalizing queues
  and retries, and balances show "can't reach SplitEco".
- **R2 Durable Object cost.** One hub per kitchen with hibernating WebSockets;
  idle kitchens cost nothing.
- **R3 Lost edits.** Covered by §5: Cookpool never writes over a SplitEco edit.
- **R4 Deploy-token budget.** SX1 and SX2 touch many workers; land one rung per day.
- **R5 No money between SX1 and SX5.** Accepted: Cookpool is unreleased.

## Open questions (default in bold)
- **Q1** Is the cooking AI deleted or switched off? **Switched off (404 and
  hidden), code kept, so it can come back.**
- **Q2** Finalize rule? **The starter closes the run, or 12 hours idle, then a
  10-minute undo.**
- **Q3** Roles? **SplitEco admin = kitchen admin, member = member; builder and
  viewer are dropped.**
