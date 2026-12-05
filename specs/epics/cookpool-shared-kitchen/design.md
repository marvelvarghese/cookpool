# Design

## Information architecture

| Prototype | Cookpool route | Built from |
|---|---|---|
| Pantry tab | `/pantry` | today's pantry data, new UI |
| Kitchen group selector + New Kitchen Group | sheet on Pantry | SplitEco groups (`/v1/kitchen/me/spliteco-groups`, create through SplitEco) |
| Use item sheet + swipe-to-use | sheet / row gesture | `kitchen.item.uses` + new auto-split expense |
| Catalogue add + configure | sheet on Pantry | worker `foods.ts`/staples as catalogue, `pantry/new` create |
| Scan (Receipt OCR / Multi-Photo) | sheet on Pantry | SplitEco `/scan` via `POST /v1/kitchen/me/ai/receipt` |
| Cook tab (recipes, filters) | `/cook` | recipes (mine, kitchen, saved) with pantry match |
| Cook page (ratio scaler) | `/recipes/[id]/cook` | cook session → dish |
| Cooked Dishes drawer | sheet on Cook | dishes of the kitchen |
| Finalize split (Equal/Servings/Exact/%) | sheet | `dish.finalize` → one finalized SplitEco expense (SX-6 run) |
| Kitchen timers (step timers) | step "Start n m timer" | worker `timers.ts` |
| Shop tab | `/shop` | shopping list (`pantry-list.ts`), run → stock |
| SplitEco tab | `/spliteco` | SplitEco balances + `GET /expenses?source=cookpool` |
| Settings & Profile (avatar) | sheet | theme + rows to `/you/*`, notifications, community, sign out |

The Home, Groups and You **tab roots** go. What they held moves:
up-for-grabs dishes → Cooked drawer and Pantry (posted dishes are pantry items
in "servings"); groups → the kitchen picker and its settings; You → Settings &
Profile. Pages that are not tabs (`/you/*`, community, recipes editor, inbox,
`/connect`) stay reachable from Settings & Profile.

## Visual system

Section 1 of parity-inventory.md is normative: tokens become CSS variables in
`globals.css` (`--ks-*`), Tailwind classes match the prototype's. One shared
kit `components/ks/` (Sheet with drag-to-close >85px, Toast single-pill 1.7s,
Pressable scale .96, Stagger 28 ms, GlassCard, Segmented, Chip, Checkbox,
ItemIcon with the 11 name rules, Avatar, Money in `en-IN`).

## Money rules

- A **use** of an item bought by someone else in a shared kitchen posts one
  finalized expense: title `Used {amount} {unit} {name}`, paid by the buyer,
  share = used / total × price, owed by the user. Personal kitchens and own
  items post nothing. Same undo window and idempotency as SX-6 runs.
- A **dish** finalize posts one itemized expense with the chosen shares
  (Equal, Servings, Exact ₹, %); Exact and % must add up before Finalize is
  enabled (the prototype did not check — a deliberate fix).
- **Settle:** partner apps cannot record payments (`splits.write — never a
  payment`). *Pay UPI* opens `upi://pay` to the payee's SplitEco payment
  handle; *Got it* and *Record* open the SplitEco settle screen. Balances
  refresh from SplitEco.

## Prototype bugs not copied

Unreachable recipe modal and timers modal (their features live on the cook
page), `ing.amount` undefined, "+ Item" on Shop adding to the pantry (it adds
to the list), Reset Demo Data (demo only).
