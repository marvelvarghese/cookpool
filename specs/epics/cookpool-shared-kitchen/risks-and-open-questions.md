# Risks and open questions

1. **Many small expenses.** One SplitEco expense per use can flood a group.
   Built as designed; if noisy, batch a person's uses per day into one
   itemized expense (owner call).
2. **No settle from partner apps.** SplitEco refuses payments from partner
   tokens; Pay UPI / Got it hand off to SplitEco. Owner may want a
   `splits.settle` scope in opensplit later.
3. **Multi-Photo** needs item recognition; it uses SplitEco `/scan` per photo
   and falls back to manual entry.
4. **Recipe kcal/protein/images** are not stored today; recipes without them
   hide those fields.
5. **Removing Home/Groups/You tabs** drops their quick entry points; they
   live in Settings & Profile and the kitchen picker.
