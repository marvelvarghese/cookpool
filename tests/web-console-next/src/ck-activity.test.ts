import type { KitchenTxn } from "@saas/contracts/kitchen";
import {
  activityDateBucket,
  countActiveFilters,
  filterActivityEntries,
  groupActivityByDate,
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
});
