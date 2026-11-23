# cookpool-masala — design

The canvas is the source of truth for look and motion. This file records what the canvas does not say: the model, the decisions, and the alternative we turned down.

## The model

- **One frame, four tabs.** Home · Kitchen · Money · You, on a floating white bar. The active tab stretches into a labelled pill. A round **+** beside the bar opens four choices: Paid a bill, Cooked, Used, Bought.
- **Kitchen is where food lives.** One search box, a 3-across grid of icon tiles, and a "Cook from" switch (All pantries, Mine, each group). Tapping an item opens its amount sheet. Picks collect in a dark tray ("n picked · Log · Cook"). To buy is a basket icon with a count. Cooking is one strip, "You can make N dishes".
- **A dish has a serving measure.** portion · bowl · plate · piece · g, with a step (½, ½, ½, 1, 50 g). The dish stores how much it makes and each claim in steps; cost splits in proportion to the steps.
- **Money pages stay in `packages/spliteco-ui`.** MY already moved them there, with a `theme` prop. This epic only adds the Tamarind theme values and the new boxes.

## Decisions (owner, 2026-11-22/23)

1. **Tamarind palette.** Cream `#FBF6F0`, brown `#8A4B2A` for actions, white cards, green for "you get", red for "you owe". Food icons keep their natural colours. No colour-filled cards. *Why:* four brighter palettes were turned down, and the owner asked for calm cards.
2. **A drawn food icon for every item, group and category.** One filled set on a 24 grid, with no emoji. *Why:* it should look and feel like a food app.
3. **A floating light tab bar, with + beside it.** *Why:* the dark pill bar did not feel calm.
4. **Screens grow out of what you tap** (clip-path morphs, springy 550–620 ms, everything off for reduced motion). *Why:* the owner wants "everything connected". It reuses MY's motion tokens.
5. **Kitchen has no shelves, segments or filter chips.** Just a grid, search, a basket and a cook strip. *Why:* each of those was tried and judged to take too much space.
6. **The amount sheet is a unit switch and a big − number +.** No presets. Remove and Update appear once an item is picked, and a chip on the tile shows the amount. *Why:* suggestion chips felt noisy.
7. **Cooking starts from the pick.** The tray's Cook grows into the dish page. Ingredients keep their own pantry, so one dish can use several. *Why:* this matches "Add from any pantry".
8. **Groups and people are rows that open searchable lists, never chips.** *Why:* a group can have 100 people.
9. **A dish is served by a measure, and people claim any amount of it.** No "Take 1" button. Only the cook finalizes. *Why:* the owner asked for any value in the dish's own measure.
10. **Up for grabs is a vertical list** on Home and Kitchen. *Why:* a horizontal strip was hard to use.
11. **Bought starts with Scan the receipt.** Add by hand shows the last purchase. Each line has − amount + and a price. Then Goes to (pantry), Paid by, and How to split (by use, equally, just me).
12. **Paid a bill is one screen.** Amount on the phone keyboard, What for, then In · Paid by · Split rows. Split opens a list of five methods (Equally, ₹, %, Shares, By use). **It always starts on Equally**; By use is a choice, never automatic. *Why:* two steps and a five-way switch were too much; the owner set Equally as the default (2026-11-23).
13. **Settle up works like Splitwise, on trust.** Any member can record any payment between any two people. It shows yours first, then others', and supports swap, a custom or partial amount, UPI · Cash · Bank, a note, and Undo. Both people are notified. *Why:* the owner wants trust, as in Splitwise, not owner-only recording.
14. **Groups and You keep every feature they have today**, redrawn. That is invite code / Copy / Share / new link, roles Owner · Admin · Can only view, Make owner or admin, the waste rule, the currency lock, leave with the last-owner block, new group, join; and on You: handle check, About, who can follow, passkeys, notifications, AI, assistants and blocked. The owner added three that the app never had: **Rename** (owners and admins), **Remove from group** (owners, and admins for non-owners; the person keeps their balance and can rejoin with the link), and **Delete group** (owners only; it goes for everyone, unsettled balances stay on each person's page, and it can't be undone).
15. **Simplify debts is a per-group switch** in group settings, on by default, using the Spliteco worker's existing simplify switch. When on, Settle up shows the fewest payments ("debts simplified"); when off, it shows who owes whom directly. Owners and admins can change it.

## The alternative we turned down

**A new component kit in `web-console-next`, apart from `spliteco-ui`.** It would be faster to start, but it would fork the look again, which is exactly the drift MY ended. Instead the Tamarind values become a third `LookTheme` (or replace `cookpool`'s values), and every screen reads `look.<token>`.

## What changes in data

Two pieces. **Group rename and delete (TM-19):** the membership worker gets `PATCH` and `DELETE` on `/v1/organizations/{org}`, for owners (and admins for rename only). Delete is soft: the ledger stays readable to its people. Member removal (`DELETE …/members/{id}`) and the simplify switch already exist.

**The serving measure (TM-10):** `dishes.serving_word` (portion, bowl, plate, piece, g) and `serving_step`. Claims stay as integer steps; `portionsHalf` is read as steps of ½ when no word is set. Splits, settle, roles and invite codes all use existing APIs.
