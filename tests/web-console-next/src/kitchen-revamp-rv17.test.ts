// cookpool-revamp RV-17: a group's page follows the owner-approved board
// RvGroup. Money, a balance's why, Settle up and Groups-on-Money went with the
// ledger (SX-2); what is left is the group page's Latest rows.

import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import type { KitchenTxn } from "@saas/contracts/kitchen";
import { latestFact, latestTitle } from "@web-console-next/components/kitchen/group-page";

const ANU = "usr_00000000000000000000000000000a01";
const DEV = "usr_00000000000000000000000000000d02";
const ME = "usr_00000000000000000000000000000f05";

const txn = (over: Partial<KitchenTxn>): KitchenTxn =>
  ({
    id: "txn_a", orgId: "org_flat", kind: "expense", title: "Gas cylinder", totalMinor: 110000, currency: "INR", occurredAt: "2026-11-13T10:00:00Z",
    createdAt: "2026-11-13T10:00:00Z", createdBy: ME, method: null, reversed: false, splits: [], ...over,
  }) as KitchenTxn;

describe("a group's page (RvGroup)", () => {
  const names = new Map([[ANU, "Anu Thomas"], [DEV, "Dev"]]);

  it("Latest rows say who did what in one line", () => {
    expect(latestTitle(txn({ splits: [{ subjectId: ME, paidMinor: 110000, owedMinor: 27500 }] }), ME, names)).toBe("You paid Gas cylinder");
    expect(latestTitle(txn({ kind: "dish", title: "Dal", createdBy: ANU }), ME, names)).toBe("Anu cooked Dal");
    expect(latestTitle(txn({ kind: "use", title: "Oil", createdBy: DEV }), ME, names)).toBe("Dev used Oil");
    // Your oil, used by Dev: you are the one paid for it (RV-23).
    expect(latestTitle(txn({ kind: "use", title: "Oil", createdBy: DEV, splits: [{ subjectId: ME, paidMinor: 9200, owedMinor: 0 }, { subjectId: DEV, paidMinor: 0, owedMinor: 9200 }] }), ME, names)).toBe("Dev used your oil");
    expect(latestTitle(txn({ kind: "waste", title: "Spinach", createdBy: ANU }), ME, names)).toBe("Spinach went to waste");
  });

  it("their one fact is from your view (RV-23): + back, your share \"₹38 you\", waste red, a payment and the rest muted", () => {
    expect(latestFact(txn({ splits: [{ subjectId: ME, paidMinor: 110000, owedMinor: 27500 }] }), ME)).toEqual({ text: "+₹825", tone: "owed" });
    expect(latestFact(txn({ kind: "dish", splits: [{ subjectId: ME, paidMinor: 0, owedMinor: 3800 }] }), ME)).toEqual({ text: "₹38 you", tone: "owe" });
    expect(latestFact(txn({ kind: "waste", splits: [{ subjectId: ANU, paidMinor: 1600, owedMinor: 800 }, { subjectId: ME, paidMinor: 0, owedMinor: 800 }] }), ME)).toEqual({ text: "₹8 you", tone: "waste" });
    // Dev paying you: the money that moved, muted.
    expect(latestFact(txn({ kind: "settlement", totalMinor: 50000, splits: [{ subjectId: DEV, paidMinor: 50000, owedMinor: 0 }, { subjectId: ME, paidMinor: 0, owedMinor: 50000 }] }), ME)).toEqual({ text: "₹500", tone: "settled" });
    // A dish you weren't in: what a portion cost.
    expect(latestFact(txn({ kind: "dish", totalMinor: 9300, splits: [{ subjectId: ANU, paidMinor: 9300, owedMinor: 3100 }, { subjectId: DEV, paidMinor: 0, owedMinor: 6200 }] }), ME)).toEqual({ text: "₹31 a portion", tone: "settled" });
    expect(latestFact(txn({ totalMinor: 3100, splits: [{ subjectId: ANU, paidMinor: 3100, owedMinor: 3100 }] }), ME)).toEqual({ text: "₹31", tone: "settled" });
  });
});

describe("the screens' source", () => {
  const root = `${cwd()}/../../apps/web-console-next/src`;
  const read = (file: string) => readFileSync(`${root}/${file}`, "utf8");

  it.each([
    "components/kitchen/activity-feed.tsx",
    "components/kitchen/new-group-dialog.tsx",
    "components/kitchen/join-group-dialog.tsx",
    "app/(kitchen)/join/[code]/page.tsx",
    "app/(kitchen)/groups/page.tsx",
    "app/(kitchen)/groups/[orgSlug]/settings/page.tsx",
  ])("%s uses tokens, no raw hex or rgba, weights of 400 and 500 only", (file) => {
    const src = read(file);
    expect(src).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(src).not.toMatch(/rgba\(/);
    expect(src).not.toMatch(/font-(semibold|bold|extrabold|black)\b/);
  });

  it.each(["app/(kitchen)/groups/[orgSlug]/page.tsx", "app/(kitchen)/people/page.tsx", "components/kitchen/canvas-group-ui.tsx", "components/kitchen/inbox-ui.tsx"])(
    "%s records no payment and reverses nothing (SX-2)",
    (file) => {
      const src = read(file);
      expect(src).not.toMatch(/useRecordPayment|RecordPayment|createSettlement|reverseTxn|flagTxn|createExpense/);
      expect(src).not.toMatch(/["`]\/money/);
    },
  );
});
