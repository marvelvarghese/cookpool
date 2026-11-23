# cookpool-masala — risks and open questions

1. **The serving measure touches money.** A rounding slip would charge someone the wrong amount. *Mitigation:* claims stay integers (steps), and finalize uses the existing largest-remainder split; tests cover ½ steps, 1 steps and 50 g steps.
2. **Morph transitions on low-end phones.** *Mitigation:* animate only clip-path, transform and opacity, and fall back to a fade below 60 fps or with reduced motion.
3. **Receipt scan accuracy.** *Default:* every line stays editable, and nothing saves without the Save tap; unmatched lines show "From the receipt".
4. **Settled — the bill's default split.** Equally, always (owner, 2026-11-23). By use is chosen by hand.
5. **Settled — remove, rename and delete.** All three are in (owner, 2026-11-23). *Risk:* deleting a group with balances. *Mitigation:* soft delete; balances stay on each person's page; the confirm says it cannot be undone.
6. **Settled — recording other people's payments.** Anyone can, on trust, like Splitwise (owner, 2026-11-23). *Mitigation:* both people are notified, it shows in the group's activity with who recorded it, and it has Undo.
