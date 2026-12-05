import type { KitchenTxn } from "@saas/contracts/kitchen";
import {
  roleWords,
} from "@web-console-next/components/kitchen/group-page";
import { activityRow } from "@web-console-next/components/kitchen/activity";

// Cookpool SM-11: Groups, a group's page and Bill under the seven rules.

const ME = "usr_0000000000000000000000000000aaaa";
const DEV = "usr_00000000000000000000000000003f9a";
const ANU = "usr_0000000000000000000000000000b0b0";
const VEENA = "usr_0000000000000000000000000000e3e3";
const names = new Map([
  [DEV, "Dev Patel"],
  [ANU, "Anu"],
  [VEENA, "veena.k"],
]);

describe("a group's activity: payments in the direction money moved", () => {
  const NOW = new Date(2026, 10, 2, 18, 0, 0);
  const payment = (from: string, to: string, minor: number): KitchenTxn => ({
    id: "txn_pay",
    orgId: "org_flat",
    kind: "settlement",
    title: "Payment",
    totalMinor: minor,
    currency: "INR",
    occurredAt: NOW.toISOString(),
    createdBy: from,
    createdAt: NOW.toISOString(),
    sourceKind: null,
    sourceId: null,
    reverses: null,
    reversed: false,
    reversedBy: null,
    method: "upi",
    note: null,
    splits: [
      { subjectId: from, paidMinor: minor, owedMinor: 0 },
      { subjectId: to, paidMinor: 0, owedMinor: minor },
    ],
  });
  const ctx = { meId: ME, canReverseAny: false, now: NOW, names };

  it("reads 'Anu paid you' as +₹400.00 in blue, not −₹400.00", () => {
    expect(activityRow(payment(ANU, ME, 40_000), ctx)).toMatchObject({
      title: "Anu paid you · UPI",
      amountText: "+₹400.00",
      tone: "owed",
    });
  });

  it("reads 'You paid Dev' as −₹25.00 in orange", () => {
    expect(activityRow(payment(ME, DEV, 2_500), ctx)).toMatchObject({
      title: "You paid Dev Patel · UPI",
      amountText: "−₹25.00",
      tone: "owe",
    });
  });
});

describe("Settings in plain words", () => {
  it("says roles plainly, and nothing for a member", () => {
    expect(roleWords("owner")).toBe("Owner");
    expect(roleWords("admin")).toBe("Admin");
    expect(roleWords("viewer")).toBe("Can only view");
    expect(roleWords("member")).toBeNull();
    expect(roleWords(null)).toBeNull();
  });
});
