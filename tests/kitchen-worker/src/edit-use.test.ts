// Editing item usage & uneven shares (item-usage-splits IU-1):
//   - POST …/uses persists weights and returns them in moves history
//   - PATCH /v1/organizations/{org}/kitchen/moves/{mov} atomically edits a
//     live use move (amount, unit/measure, consumers, uneven weights), keeping
//     stock, cost and balances in sync
//   - Transitions between txn and no-txn, editing on a used_up item, ask_first
//     guard, group trust permissions, refusals, idempotency replay, and
//     personal PATCH /v1/kitchen/me/moves/{mov}.

import type {
  ApproveAskResponse,
  AskResponse,
  BalancesResponse,
  EditMoveResponse,
  KitchenItem,
  KitchenItemResponse,
  KitchenStockMove,
  MovesResponse,
  StockMoveResponse,
} from "@saas/contracts/kitchen";
import { createHarness, envelope, newGroup, type Envelope, type Group, type Harness } from "./harness.js";

const NOW = new Date("2026-11-28T08:00:00.000Z");
const MINUTE = 60_000;

const RAHUL = "usr_rahul";
const MEERA = "usr_meera"; // buyer
const ANU = "usr_anu";
const DEV = "usr_dev";
const VIEWER = "usr_viewer";
const OUTSIDER = "usr_outsider";

let h: Harness;
let clock: Date;
let flat: Group;

beforeEach(() => {
  clock = NOW;
  h = createHarness({ deps: { now: () => clock } });
  flat = newGroup("Flat 4B");
  h.grant(RAHUL, flat, "owner");
  h.grant(MEERA, flat, "builder");
  h.grant(ANU, flat, "builder");
  h.grant(DEV, flat, "builder");
  h.grant(VIEWER, flat, "viewer");
});

afterEach(() => h.close());

function tick(ms = MINUTE): void {
  clock = new Date(clock.getTime() + ms);
}

async function call<T>(
  method: string,
  url: string,
  as: string | null,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<{ status: number; body: Envelope<T> }> {
  const res = await h.call(method, url, { as, ...(body !== undefined ? { body } : {}), ...(headers ? { headers } : {}) });
  return { status: res.status, body: await envelope<T>(res) };
}

const me = (rest: string) => `/v1/kitchen/me/${rest}`;
const groupPath = (g: Group, rest: string) => `/v1/organizations/${g.publicId}/kitchen/${rest}`;

const milk = { name: "Milk", category: "Dairy", quantity: "1", unit: "L", priceMinor: 6000 };

async function addGroupItem(as: string, body: Record<string, unknown> = milk): Promise<KitchenItem> {
  const res = await call<KitchenItemResponse>("POST", groupPath(flat, "items"), as, body);
  expect(res.status).toBe(201);
  return res.body.data.item;
}

async function balances(): Promise<Record<string, number>> {
  const res = await call<BalancesResponse>("GET", groupPath(flat, "balances"), RAHUL);
  expect(res.status).toBe(200);
  const all = res.body.data.balances;
  expect(all.reduce((a, b) => a + b.balanceMinor, 0)).toBe(0);
  return Object.fromEntries(all.filter((b) => b.balanceMinor !== 0).map((b) => [b.subjectId, b.balanceMinor]));
}

async function movesOf(item: KitchenItem, personal = false): Promise<KitchenStockMove[]> {
  const path = personal ? me(`items/${item.id}/moves`) : groupPath(flat, `items/${item.id}/moves`);
  const res = await call<MovesResponse>("GET", path, personal ? MEERA : RAHUL);
  expect(res.status).toBe(200);
  return res.body.data.moves;
}

describe("IU-1: uneven weights and atomic move edits", () => {
  it("persists weights on POST …/uses and returns them in moves history", async () => {
    const item = await addGroupItem(MEERA);
    const used = await call<StockMoveResponse>("POST", groupPath(flat, `items/${item.id}/uses`), ANU, {
      quantity: "300",
      unit: "ml",
      consumers: [ANU, DEV],
      weights: [2, 1],
    });
    expect(used.status).toBe(201);
    expect(used.body.data.move.weights).toEqual([2, 1]);
    expect(used.body.data.move.costMinor).toBe(1800);
    // Anu owes 2/3 (1200), Dev owes 1/3 (600), Meera paid 1800.
    expect(await balances()).toEqual({ [MEERA]: 1800, [ANU]: -1200, [DEV]: -600 });

    const list = await movesOf(item);
    expect(list[0]!.weights).toEqual([2, 1]);
  });

  it("edits a group use move atomically: updates stock, cost, uneven shares, and balances", async () => {
    const item = await addGroupItem(MEERA);
    const used = await call<StockMoveResponse>("POST", groupPath(flat, `items/${item.id}/uses`), ANU, {
      quantity: "200",
      unit: "ml",
      consumers: [ANU],
    });
    expect(used.status).toBe(201);
    const oldMove = used.body.data.move;
    expect(await balances()).toEqual({ [MEERA]: 1200, [ANU]: -1200 });

    tick();
    // Another member (DEV) edits ANU's use on group trust: 500 ml split 3:2 between ANU and DEV.
    const edited = await call<EditMoveResponse>(
      "PATCH",
      groupPath(flat, `moves/${oldMove.id}`),
      DEV,
      { quantity: "500", unit: "ml", consumers: [ANU, DEV], weights: [3, 2] },
      { "Idempotency-Key": "edit-1" },
    );
    expect(edited.status).toBe(200);
    expect(edited.body.data.item.qtyLeftMilli).toBe(500_000);
    expect(edited.body.data.move.qtyMilli).toBe(500_000);
    expect(edited.body.data.move.costMinor).toBe(3000);
    expect(edited.body.data.move.weights).toEqual([3, 2]);
    expect(edited.body.data.move.revises).toBe(oldMove.id);
    expect(edited.body.data.replaced.id).toBe(oldMove.id);
    expect(edited.body.data.replaced.replacedBy).toBe(edited.body.data.move.id);
    expect(edited.body.data.replaced.undone).toBe(true);
    // Balances reflect only the new 3000 split 1800 / 1200.
    expect(await balances()).toEqual({ [MEERA]: 3000, [ANU]: -1800, [DEV]: -1200 });

    // Idempotent replay with the same key returns 200 and writes nothing more.
    const replay = await call<EditMoveResponse>(
      "PATCH",
      groupPath(flat, `moves/${oldMove.id}`),
      DEV,
      { quantity: "500", unit: "ml", consumers: [ANU, DEV], weights: [3, 2] },
      { "Idempotency-Key": "edit-1" },
    );
    expect(replay.status).toBe(200);
    expect(replay.body.data.move.id).toBe(edited.body.data.move.id);

    // A second edit on the already-replaced move is 409 already_reversed.
    const second = await call<EditMoveResponse>(
      "PATCH",
      groupPath(flat, `moves/${oldMove.id}`),
      DEV,
      { quantity: "100", unit: "ml", consumers: [DEV] },
      { "Idempotency-Key": "edit-2" },
    );
    expect(second.status).toBe(409);
    expect(second.body.error.details?.reason).toBe("already_reversed");
  });

  it("handles buyer-only (no txn) <-> shared (with txn) transitions and waking a used_up item", async () => {
    const item = await addGroupItem(MEERA);
    // Buyer uses the entire 1 L -> item becomes used_up, no txn posted.
    const used = await call<StockMoveResponse>("POST", groupPath(flat, `items/${item.id}/uses`), MEERA, {
      quantity: "1",
      unit: "L",
      consumers: [MEERA],
    });
    expect(used.status).toBe(201);
    expect(used.body.data.item.state).toBe("used_up");
    expect(used.body.data.txn).toBeNull();

    tick();
    // Edit it down to 500 ml shared with ANU -> wakes item to active and posts a txn.
    const edited1 = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${used.body.data.move.id}`), MEERA, {
      quantity: "500",
      unit: "ml",
      consumers: [MEERA, ANU],
    });
    expect(edited1.status).toBe(200);
    expect(edited1.body.data.item.state).toBe("active");
    expect(edited1.body.data.item.qtyLeftMilli).toBe(500_000);
    expect(edited1.body.data.txn).not.toBeNull();
    expect(await balances()).toEqual({ [MEERA]: 1500, [ANU]: -1500 });

    tick();
    // Edit the new move back to buyer-only -> reverses txn, posts no new txn, balances return to 0.
    const edited2 = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${edited1.body.data.move.id}`), MEERA, {
      quantity: "500",
      unit: "ml",
      consumers: [MEERA],
    });
    expect(edited2.status).toBe(200);
    expect(edited2.body.data.txn).toBeNull();
    expect(await balances()).toEqual({});
  });

  it("refuses over-draw, viewer, non-member, non-use move, and ask_first when caller must ask", async () => {
    const item = await addGroupItem(MEERA, { ...milk, askFirst: true, allowed: [ANU] });
    // ANU is allowed, uses 400 ml.
    const used = await call<StockMoveResponse>("POST", groupPath(flat, `items/${item.id}/uses`), ANU, {
      quantity: "400",
      unit: "ml",
      consumers: [ANU],
    });
    expect(used.status).toBe(201);
    const moveId = used.body.data.move.id;

    // DEV must ask -> 403 ask_first.
    const devEdit = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${moveId}`), DEV, {
      quantity: "500",
      unit: "ml",
      consumers: [ANU],
    });
    expect(devEdit.status).toBe(403);
    expect(devEdit.body.error.details?.reason).toBe("ask_first");

    // VIEWER lacks kitchen.item.use -> opaque 404 from requireGroupAction.
    const viewerEdit = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${moveId}`), VIEWER, {
      quantity: "500",
      unit: "ml",
      consumers: [ANU],
    });
    expect(viewerEdit.status).toBe(404);

    // Over-draw (> 1000 ml restored) -> 409 insufficient_stock.
    const over = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${moveId}`), ANU, {
      quantity: "1200",
      unit: "ml",
      consumers: [ANU],
    });
    expect(over.status).toBe(409);
    expect(over.body.error.details?.reason).toBe("insufficient_stock");

    // Non-member consumer -> 422 not_in_group.
    const outsider = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${moveId}`), ANU, {
      quantity: "500",
      unit: "ml",
      consumers: [OUTSIDER],
    });
    expect(outsider.status).toBe(422);
    expect(outsider.body.error.details?.reason).toBe("not_in_group");

    // Waste move cannot be edited -> 409 not_reversible.
    const wasted = await call<StockMoveResponse>("POST", groupPath(flat, `items/${item.id}/waste`), MEERA, {
      quantity: "100",
      unit: "ml",
    });
    expect(wasted.status).toBe(201);
    const editWaste = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${wasted.body.data.move.id}`), MEERA, {
      quantity: "50",
      unit: "ml",
      consumers: [MEERA],
    });
    expect(editWaste.status).toBe(409);
    expect(editWaste.body.error.details?.reason).toBe("not_reversible");
  });

  it("repoints an approved ask to the revised move/txn when edited", async () => {
    const item = await addGroupItem(MEERA, { ...milk, askFirst: true });
    const asked = await call<AskResponse>("POST", groupPath(flat, `items/${item.id}/asks`), DEV, {
      quantity: "200",
      unit: "ml",
      consumers: [DEV],
    });
    expect(asked.status).toBe(201);
    const approved = await call<ApproveAskResponse>(
      "POST",
      groupPath(flat, `asks/${asked.body.data.ask.id}/approve`),
      MEERA,
      {},
    );
    expect(approved.status).toBe(201);
    const oldMoveId = approved.body.data.move.id;

    tick();
    const edited = await call<EditMoveResponse>("PATCH", groupPath(flat, `moves/${oldMoveId}`), MEERA, {
      quantity: "300",
      unit: "ml",
      consumers: [DEV, ANU],
    });
    expect(edited.status).toBe(200);
    const askRow = h.db.prepare("SELECT state, move_id, txn_id FROM kitchen_asks").get() as {
      state: string;
      move_id: string;
      txn_id: string;
    };
    expect(askRow.state).toBe("approved");
    expect(`mov_${askRow.move_id.replace(/-/g, "")}`).toBe(edited.body.data.move.id);
    expect(`txn_${askRow.txn_id.replace(/-/g, "")}`).toBe(edited.body.data.txn!.id);
  });

  it("edits a personal use move and isolates it to its owner", async () => {
    const created = await call<KitchenItemResponse>("POST", me("items"), MEERA, milk);
    expect(created.status).toBe(201);
    const item = created.body.data.item;

    const used = await call<StockMoveResponse>("POST", me(`items/${item.id}/uses`), MEERA, {
      quantity: "250",
      unit: "ml",
    });
    expect(used.status).toBe(201);

    // Another user gets 404.
    const other = await call<EditMoveResponse>("PATCH", me(`moves/${used.body.data.move.id}`), ANU, {
      quantity: "500",
      unit: "ml",
    });
    expect(other.status).toBe(404);

    // Owner edits 250 ml -> 500 ml.
    const edited = await call<EditMoveResponse>("PATCH", me(`moves/${used.body.data.move.id}`), MEERA, {
      quantity: "500",
      unit: "ml",
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data.item.qtyLeftMilli).toBe(500_000);
    expect(edited.body.data.move.qtyMilli).toBe(500_000);
    expect(edited.body.data.move.revises).toBe(used.body.data.move.id);
    expect(edited.body.data.txn).toBeNull();
  });
});
