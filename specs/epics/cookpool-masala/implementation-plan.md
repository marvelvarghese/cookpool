# cookpool-masala — implementation plan

One task, one PR, on `orun/TM-n-<slug>` with an `Orun-Task: TM-n` trailer. Each PR is checked against the canvas in both light and dark, at 375 px.

## TM0 — the spec
- **TM-1** this doc set and the contracts. **Done when:** merged.

## TM1 — the look and the frame
- **TM-2** Tamarind tokens in `look.ts` (bg, surface, ink, muted, line, primary, soft, get, owe, plus the tints t1, t2, neu), with dark values; a `tamarind` theme that Cookpool uses.
- **TM-3** the food icon set as one component (`<FoodIcon name>`) and the catalogue it maps from (items, groups, bill categories).
- **TM-4** the floating tab bar (the active tab stretches to a pill), the + menu (Paid a bill, Cooked, Used, Bought), morph primitives (circle-from-button, inset-from-rect), and the hidden-when-closed rule.
- **Done when:** every tab on stage wears the look, and the + menu pops in and out; reduced motion is honoured.

## TM2 — the Kitchen grid
- **TM-5** Kitchen: search, the 3-across grid, low dots, the basket with its count, "You can make N" strip, the Cook from sheet.
- **TM-6** the amount sheet (unit switch from the item's measures, − big number +, the before → after bar, Remove / Update), the chip on the tile, the tray (n picked · Log · Cook), and Log with Undo.
- **Done when:** on stage you pick three items in their own units, see their chips, and Log them.

## TM3 — cooking
- **TM-7** the cook list sheet: Can make / Missing 1 (Missing → add to To buy) from the existing recipe match, My recipes, Cook something new; and the To buy sheet with ticks.
- **TM-8** the dish page: a header with Save recipe, Cost · Makes · Each, ingredients with inline steppers and their pantry, Share with and Split now / Let them claim rows, a searchable people sheet with per-person steppers, and Cook & post.
- **Done when:** a dish cooked from the tray posts to a group and shows in My recipes.

## TM4 — dishes by any measure
- **TM-10** migration `620_kitchen_dish_serving`, the contracts and the worker: serving word and step on a dish; claims and finalize in steps.
- **TM-9** Up for grabs (vertical rows) on Home and Kitchen; the dish page for members (How much did you have? − n +) and for the cook (Finalize by what each had).
- **Sequencing:** TM-10 lands before TM-9, so the screen reads real data.
- **Done when:** a dish in bowls is claimed ½ and 1½ by two people and finalized.

## TM5 — buying
- **TM-11** the Bought screen: add by hand (showing the last purchase), lines with − amount + and price, Goes to, Paid by, How to split; opened from + → Bought and from To buy's "Got n".
- **TM-12** Scan the receipt: the camera, the scan animation, and lines filled from the existing receipt read, with To buy matches ticked.
- **Done when:** a scanned receipt lands in Flat 4B's pantry and clears the To buy lines it matched.

## TM6 — money
- **TM-13** the one-screen bill: amount, What for, Equally by default, In / Paid by / Split rows, the method list, and per-person rows for each method with a live "Owes ₹", saving only once it adds up.
- **TM-20** the Spliteco worker records a payment between any two members (`fromSubjectId`), on trust, naming who recorded it. Lands before TM-14.
- **TM-14** settle up, on trust: anyone records any payment; fewest payments when the group simplifies debts, who owes whom when it doesn't (yours, then others'), Record a different payment, From / To with swap, a custom or partial amount, UPI · Cash · Bank, a note, Undo; opened from the group balance and a person's page.
- **Done when:** one bill per method saves, and a ₹100-of-₹220 payment leaves ₹120 owed.

## TM7 — groups and You
- **TM-19** the membership worker: rename (`PATCH`, owners and admins) and soft delete (`DELETE`, owners) of a group, through api-edge, with contracts and the SDK. Lands before TM-15.
- **TM-15** the group page (faces, balance, Activity · Pantry · Money, + Add), invite, settings (rename, members and roles with Remove from group, rules, Simplify debts, currency lock, leave, Delete group), new group, and join with its error states; Join and + New at the top of Groups.
- **TM-16** You: the profile header and edit (handle check, About, who can follow), the cooking card with Recipes | Cooks, account and passkeys, notifications, AI, assistants, blocked, sign out.
- **Done when:** each of those flows runs on stage.

## TM8 — Home, old screens out
- **TM-17** Home: greeting, balance pill, quick actions, Cook tonight, Up for grabs, Needs you.
- **TM-18** close-out: delete the old frame's screens that this epic replaces, update IMPLEMENTATION-STATUS and the Feature map.
- **Done when:** no route renders an old screen.
