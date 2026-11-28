import type { KitchenItem, KitchenStockMove } from "@saas/contracts/kitchen";
import {
  canEditUseMove,
  historyRows,
  logRequest,
  shareBreakdown,
  whoHadIt,
} from "../../../apps/web-console-next/src/components/kitchen/item-use";
import {
  editRefusal,
  initialEditPick,
  initialShareState,
  requestWeights,
  restoredPickItem,
  stepWeight,
  weightLabel,
} from "../../../apps/web-console-next/src/components/kitchen/edit-use";

const item: KitchenItem = {
  id: "itm_milk",
  pantry: { kind: "group", orgId: "org_1", slug: "flat-4b", name: "Flat 4B" },
  name: "Milk",
  category: "Dairy",
  dimension: "volume",
  displayUnit: "L",
  qtyBought: 1,
  qtyLeft: 0.4,
  qtyBoughtMilli: 1_000_000,
  qtyLeftMilli: 400_000,
  priceMinor: 6000,
  currency: "INR",
  unitPriceMinor: 6000,
  worthMinor: 2400,
  paidBy: "usr_meera",
  boughtOn: "2026-11-28",
  expiresOn: null,
  daysToUseBy: null,
  wastePolicy: "split_equally",
  wastePolicyOverride: null,
  state: "active",
  version: 2,
  createdBy: "usr_meera",
  createdAt: "2026-11-28T08:00:00.000Z",
  updatedAt: "2026-11-28T09:00:00.000Z",
  measures: [{ id: "msr_1", one: "glass", many: "glasses", count: 1, amountMilli: 250_000 }],
};

function makeMove(overrides: Partial<KitchenStockMove> = {}): KitchenStockMove {
  return {
    id: "mov_1",
    itemId: "itm_milk",
    kind: "use",
    qtyMilli: 600_000,
    quantity: 600,
    unit: "ml",
    label: null,
    costMinor: 3600,
    actor: "usr_anu",
    consumers: ["usr_anu", "usr_dev"],
    weights: null,
    txnId: "txn_1",
    reverses: null,
    revises: null,
    at: "2026-11-28T09:00:00.000Z",
    undone: false,
    undoneBy: null,
    replacedBy: null,
    ...overrides,
  };
}

describe("IU-1: uneven shares and edit-use view models", () => {
  it("computes uneven weights only in shares mode when weights differ", () => {
    expect(requestWeights("equal", ["a", "b"], { a: 2, b: 1 })).toBeNull();
    expect(requestWeights("shares", ["a"], { a: 2 })).toBeNull();
    expect(requestWeights("shares", ["a", "b"], { a: 2, b: 2 })).toBeNull();
    expect(requestWeights("shares", ["a", "b"], { a: 2, b: 1 })).toEqual([2, 1]);
    expect(stepWeight(1, 1)).toBe(1.5);
    expect(stepWeight(1, -1)).toBe(0.5);
    expect(stepWeight(0.5, -1)).toBe(0.5);
    expect(weightLabel(0.5)).toBe("½");
    expect(weightLabel(1.5)).toBe("1½");
    expect(weightLabel(2)).toBe("2");
  });

  it("restores share mode, weights, stock, and AmountPick from a move", () => {
    const move = makeMove({ qtyMilli: 500_000, unit: "L", label: "2 glasses", costMinor: 3000, weights: [2, 1] });
    const shares = initialShareState(move);
    expect(shares.mode).toBe("shares");
    expect(shares.weightsById).toEqual({ usr_anu: 2, usr_dev: 1 });

    const usedUp: KitchenItem = { ...item, qtyLeftMilli: 0, worthMinor: 0, state: "used_up" };
    const restored = restoredPickItem(usedUp, move);
    expect(restored.state).toBe("active");
    expect(restored.qtyLeftMilli).toBe(500_000);
    expect(restored.worthMinor).toBe(3000);

    // Measure label restores the measure chip.
    const pick = initialEditPick(restoredPickItem(item, move), move);
    expect(pick.unit).toBe("m:glass");
    expect(pick.count).toBe(2);
    expect(pick.rest).toBe(false);
  });

  const names = new Map<string, string | null>([
    ["usr_meera", "Meera"],
    ["usr_anu", "Anu"],
    ["usr_dev", "Dev"],
  ]);

  it("applies weights in shareBreakdown, logRequest, and whoHadIt", () => {
    const breakdown = shareBreakdown({
      item,
      qtyMilli: 300_000,
      consumers: ["usr_anu", "usr_dev"],
      weights: [2, 1],
      meId: "usr_anu",
      names,
    });
    expect(breakdown.costMinor).toBe(1800);
    expect(breakdown.lines.map((l) => [l.subjectId, l.amountMinor])).toEqual([
      ["usr_anu", 1200],
      ["usr_dev", 600],
    ]);

    const body = logRequest(item, 300_000, ["usr_anu", "usr_dev"], null, [2, 1]);
    expect(body).toEqual({ quantity: "300", unit: "ml", consumers: ["usr_anu", "usr_dev"], weights: [2, 1] });

    const had = whoHadIt([makeMove({ qtyMilli: 300_000, costMinor: 1800, weights: [2, 1] })], item, {
      meId: "usr_anu",
      names,
    });
    expect(had.map((r) => [r.subjectId, r.qtyMilli, r.costMinor])).toEqual([
      ["usr_anu", 200_000, 1200],
      ["usr_dev", 100_000, 600],
    ]);
  });

  it("hides superseded moves and edit reversals in historyRows while keeping user undos", () => {
    const oldUse = makeMove({ id: "mov_old", undone: true, undoneBy: "mov_rev", replacedBy: "mov_new" });
    const editRev = makeMove({ id: "mov_rev", kind: "reversal", reverses: "mov_old", consumers: null });
    const newUse = makeMove({ id: "mov_new", revises: "mov_old", weights: [2, 1] });
    const userUndone = makeMove({ id: "mov_u1", undone: true, undoneBy: "mov_urev", replacedBy: null });
    const userRev = makeMove({ id: "mov_urev", kind: "reversal", reverses: "mov_u1", consumers: null });

    const rows = historyRows([newUse, editRev, oldUse, userRev, userUndone], {
      item,
      meId: "usr_anu",
      names,
      now: new Date("2026-11-28T09:05:00.000Z"),
    });
    const ids = rows.map((r) => r.id);
    expect(ids).toContain("mov_new");
    expect(ids).toContain("mov_u1");
    expect(ids).toContain("mov_urev");
    expect(ids).not.toContain("mov_old");
    expect(ids).not.toContain("mov_rev");
    const editedRow = rows.find((r) => r.id === "mov_new")!;
    expect(editedRow.when).toContain("Uneven split");
    expect(editedRow.when).toContain("Edited");
  });

  it("gates canEditUseMove by write permission, live state, and askFirst", () => {
    const live = makeMove();
    expect(canEditUseMove(live, { personal: false, canWrite: true, mustAsk: false })).toBe(true);
    expect(canEditUseMove(live, { personal: false, canWrite: true, mustAsk: true })).toBe(false);
    expect(canEditUseMove(live, { personal: false, canWrite: false })).toBe(false);
    expect(canEditUseMove(makeMove({ undone: true }), { personal: false, canWrite: true })).toBe(false);
    expect(canEditUseMove(makeMove({ kind: "waste" }), { personal: false, canWrite: true })).toBe(false);
    expect(editRefusal({ reason: "ask_first", message: "no" }, { item, meId: null })).toContain("permission");
  });
});
