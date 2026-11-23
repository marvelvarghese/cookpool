# cookpool-masala — risks and open questions

1. **The serving measure touches money.** A rounding slip would charge someone the wrong amount. *Mitigation:* claims stay integers (steps), and finalize uses the existing largest-remainder split; tests cover ½ steps, 1 steps and 50 g steps.
2. **Morph transitions on low-end phones.** *Mitigation:* animate only clip-path, transform and opacity, and fall back to a fade below 60 fps or with reduced motion.
3. **Receipt scan accuracy.** *Default:* every line stays editable, and nothing saves without the Save tap; unmatched lines show "From the receipt".
4. **Open — groceries split by use vs equally by default.** *Default:* By use when the bill goes to a pantry (as today); the owner may flip it.
5. **Open — removing a member, renaming or deleting a group.** The app has never had these. *Default:* out of scope; ask the owner before adding.
6. **Open — Settle up for other people's debts.** Recording "Joel paid Anu" changes two other people's balances. *Default:* allowed for owners and admins only, with a notification to both.
