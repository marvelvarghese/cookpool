# Risks and open questions

## Risks
- **R1 SplitEco is down.** Cookpool still works for cooking; finalizing queues
  and retries, and balances show "can't reach SplitEco".
- **R2 Durable Object cost.** One hub per kitchen with hibernating WebSockets;
  idle kitchens cost nothing.
- **R3 Lost edits.** Covered by §5: Cookpool never writes over a SplitEco edit.
- **R4 Deploy-token budget.** SX1 and SX6 touch many workers; land one rung per day.

## Open questions (default in bold)
- **Q1** Does all AI move to SplitEco, or only receipt scanning? **Only
  scanning now; the cooking AI stays on Cookpool's key until SplitEco offers it.**
- **Q2** Finalize rule? **The starter closes the run, or 12 hours idle, then a
  10-minute undo.**
- **Q3** Roles? **SplitEco admin = kitchen admin, member = member; builder and
  viewer are dropped.**
- **Q4** Tripeco in this epic? **Yes, moved before in-repo Spliteco is deleted (SX-7).**
