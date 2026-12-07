import type { KitchenItem, KitchenSplitecoActivity, KitchenTxn } from "@saas/contracts/kitchen";
import {
  activityDateBucket,
  countActiveFilters,
  filterActivityEntries,
  groupActivityByDate,
  mergeActivityEntries,
  pantryItemsToActivityEntries,
  splitecoActivityToEntries,
  toActivityEntries,
} from "@web-console-next/components/kitchen/ck-activity";

const NOW = new Date("2026-12-06T12:00:00Z");

const txn = (over: Partial<KitchenTxn> & { id: string; kind: KitchenTxn["kind"] }): KitchenTxn =>
  ({
    orgId: "org_1",
    occurredAt: "2026-12-06T10:00:00Z",
    createdAt: "2026-12-06T10:00:00Z",
    createdBy: "usr_me",
    title: "Fresh Milk",
    note: null,
    method: null,
    totalMinor: 6400,
    currency: "INR",
    splits: [],
    reversed: false,
    sourceKind: null,
    sourceId: null,
    ...over,
  }) as KitchenTxn;

describe("Clay Kitchen Activity helpers (CK-5)", () => {
  it("buckets timestamps into Today, Yesterday, and Earlier", () => {
    expect(activityDateBucket("2026-12-06T08:00:00Z", NOW)).toBe("Today");
    expect(activityDateBucket("2026-12-05T15:00:00Z", NOW)).toBe("Yesterday");
    expect(activityDateBucket("2026-12-01T15:00:00Z", NOW)).toBe("Earlier");
  });

  it("maps KitchenTxns, skips reversals, and supports type/person/date/search filters", () => {
    const entries = toActivityEntries(
      [
        txn({ id: "t1", kind: "use", title: "Fresh Milk", createdBy: "usr_me", occurredAt: "2026-12-06T09:00:00Z" }),
        txn({ id: "t2", kind: "expense", title: "Paneer Block", createdBy: "usr_anu", occurredAt: "2026-12-05T09:00:00Z" }),
        txn({ id: "t3", kind: "reversal", title: "Undo", createdBy: "usr_me" }),
      ],
      {
        meId: "usr_me",
        names: new Map([["usr_anu", "Anu"]]),
        memberIndex: new Map([
          ["usr_me", 0],
          ["usr_anu", 1],
        ]),
        now: NOW,
      },
    );
    expect(entries).toHaveLength(2);
    expect(filterActivityEntries(entries, { typeFilter: "use", memberFilter: "all", dateFilter: "all", search: "" })).toHaveLength(1);
    expect(filterActivityEntries(entries, { typeFilter: "all", memberFilter: "usr_anu", dateFilter: "Yesterday", search: "paneer" })).toHaveLength(1);
    expect(countActiveFilters({ typeFilter: "use", memberFilter: "usr_anu", dateFilter: "all" })).toBe(2);

    const grouped = groupActivityByDate(entries);
    expect(grouped.map((g) => g.label)).toEqual(["Today", "Yesterday"]);
  });

  it("merges SplitEco activity and pantry item additions newest-first", () => {
    const sp = splitecoActivityToEntries(
      [
        {
          id: "exp_1",
          title: "Used 250ml Fresh Milk",
          amountMinor: 1600,
          currency: "INR",
          date: "2026-12-06T11:00:00Z",
          paidBy: [{ splitecoUserId: "sp_anu", displayName: "Anu" }],
          usedBy: [{ splitecoUserId: "sp_me", displayName: "You" }],
        } as KitchenSplitecoActivity,
      ],
      { meSplitecoId: "sp_me", now: NOW },
    );
    const pi = pantryItemsToActivityEntries(
      [
        {
          id: "itm_1",
          name: "Organic Eggs",
          qtyBought: 12,
          displayUnit: "pcs",
          priceMinor: 14400,
          createdAt: "2026-12-06T09:00:00Z",
          createdBy: "usr_me",
          paidBy: "usr_me",
        } as unknown as KitchenItem,
      ],
      { meId: "usr_me", names: new Map(), memberIndex: new Map([["usr_me", 0]]), now: NOW },
    );
    const merged = mergeActivityEntries([], sp, pi);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe("sp_exp_1");
    expect(merged[0]?.type).toBe("use");
    expect(merged[1]?.id).toBe("pi_itm_1");
    expect(merged[1]?.type).toBe("add");
  });
});
