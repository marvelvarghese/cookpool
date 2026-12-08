// The SplitEco tab (cookpool-shared-kitchen KS-9): balances from where you
// stand, Pay UPI / Got it / ✓, and activity filtered and grouped by date.

import type { KitchenBalances, KitchenSplitecoActivity } from "@saas/contracts/kitchen";
import {
  activityDateLabel,
  activityRow,
  balanceLine,
  cookpoolBalancesView,
  filterActivity,
  groupActivity,
  settleAction,
  splitecoBalancesView,
  splitecoKitchen,
  upiPayUrl,
} from "@web-console-next/components/kitchen/spliteco-tab";
import { formatINR } from "@web-console-next/components/ks/format";

const money = (n: number) => formatINR(n, true);
const ME = "sub_rahul";

const balances: KitchenBalances = {
  youOwe: [{ currency: "INR", amountMinor: 35050 }],
  youAreOwed: [{ currency: "INR", amountMinor: 12000 }],
  withYou: [
    { splitecoUserId: "sub_anu", subjectId: "usr_anu", displayName: "Anu", direction: "you_owe", currency: "INR", amountMinor: 35050 },
    { splitecoUserId: "sub_meera", subjectId: null, displayName: "Meera", direction: "owes_you", currency: "INR", amountMinor: 12000 },
  ],
  people: [
    { splitecoUserId: ME, subjectId: "usr_rahul", displayName: "Rahul", isMe: true, net: [] },
    { splitecoUserId: "sub_anu", subjectId: "usr_anu", displayName: "Anu", isMe: false, net: [] },
    { splitecoUserId: "sub_meera", subjectId: null, displayName: "Meera", isMe: false, net: [] },
    { splitecoUserId: "sub_dev", subjectId: null, displayName: "Dev", isMe: false, net: [] },
  ],
  splitecoUrl: "https://spliteco.app/orgs/home/splits?group=grp_1",
};

describe("balances", () => {
  it("list every other member with their net, the totals, and the open count", () => {
    const v = splitecoBalancesView(balances, [{ splitecoUserId: "sub_anu", upiId: "anu@okaxis" }]);
    expect(v.rows.map((r) => [r.name, r.net, r.index, r.upiId])).toEqual([
      ["Anu", -350.5, 1, "anu@okaxis"],
      ["Meera", 120, 2, null],
      ["Dev", 0, 3, null],
    ]);
    expect([v.owedToYou, v.youOwe, v.openCount]).toEqual([120, 350.5, 2]);
    expect(v.rows.map((r) => balanceLine(r.net, money))).toEqual(["You owe ₹350.50", "Owes you ₹120.00", "Settled"]);
  });

  it("Pay UPI to a handle, Settle in SplitEco without one, Got it when owed, ✓ when settled", () => {
    const [anu, meera, dev] = splitecoBalancesView(balances, [{ splitecoUserId: "sub_anu", upiId: "anu@okaxis" }]).rows;
    expect(settleAction(anu!)).toEqual({ kind: "pay_upi", href: "upi://pay?pa=anu%40okaxis&pn=Anu&am=350.50&cu=INR&tn=Cookpool" });
    expect(settleAction({ ...anu!, upiId: null })).toEqual({ kind: "settle_in_spliteco" });
    expect(settleAction(meera!)).toEqual({ kind: "got_it" });
    expect(settleAction(dev!)).toEqual({ kind: "settled" });
    expect(upiPayUrl("a@b", "Anu Mathew", 5)).toBe("upi://pay?pa=a%40b&pn=Anu%20Mathew&am=5.00&cu=INR&tn=Cookpool");
  });

  it("show the kept kitchen when it is a group, else the first group", () => {
    const pantries = [{ kind: "personal" }, { kind: "group", orgId: "org_a" }, { kind: "group", orgId: "org_b" }];
    expect(splitecoKitchen("org_b", pantries)).toBe("org_b");
    expect(splitecoKitchen("all", pantries)).toBe("org_a");
    expect(splitecoKitchen("all", [{ kind: "personal" }])).toBeNull();
  });
});

const p = (id: string, name: string, amountMinor: number) => ({ splitecoUserId: id, displayName: name, amountMinor });
const used: KitchenSplitecoActivity = { id: "e1", title: "Used 200 g Paneer", date: "2026-12-05", currency: "INR", amountMinor: 8000, paidBy: [p("sub_anu", "Anu", 8000)], usedBy: [p(ME, "Rahul", 8000)] };
const theyUsed: KitchenSplitecoActivity = { id: "e2", title: "Used 1 l Milk", date: "2026-12-04", currency: "INR", amountMinor: 6000, paidBy: [p(ME, "Rahul", 6000)], usedBy: [p("sub_anu", "Anu", 6000)] };
const others: KitchenSplitecoActivity = { id: "e3", title: "Dal tadka", date: "2026-11-20", currency: "INR", amountMinor: 30000, paidBy: [p("sub_anu", "Anu", 30000)], usedBy: [p("sub_anu", "Anu", 10000), p("sub_meera", "Meera", 10000), p("sub_dev", "Dev", 10000)] };
const list = [others, used, theyUsed];
const now = new Date(2026, 11, 5, 12);

describe("activity", () => {
  it("filters All activity / You used / Others used", () => {
    expect(filterActivity(list, ME, "all").map((a) => a.id)).toEqual(["e3", "e1", "e2"]);
    expect(filterActivity(list, ME, "you_used").map((a) => a.id)).toEqual(["e1"]);
    expect(filterActivity(list, ME, "they_used").map((a) => a.id)).toEqual(["e2"]);
    expect(filterActivity([others], ME, "you_used")).toEqual([]);
  });

  it("groups by date label, newest first", () => {
    expect(groupActivity(list, now).map((g) => [g.label, g.items.map((a) => a.id)])).toEqual([
      ["Today", ["e1"]],
      ["Yesterday", ["e2"]],
      ["20 Nov", ["e3"]],
    ]);
    expect(activityDateLabel("2025-03-01", now)).toBe("1 Mar 2025");
    expect(activityDateLabel("", now)).toBe("Earlier");
  });

  it("words a row with who used, who paid, and a signed amount", () => {
    expect(activityRow(used, ME, money)).toMatchObject({ line: "Rahul used · Paid by Anu", amount: "-₹80.00", tone: "owe" });
    expect(activityRow(theyUsed, ME, money)).toMatchObject({ line: "Anu used · Paid by Rahul", amount: "+₹60.00", tone: "owed" });
    expect(activityRow(others, ME, money)).toMatchObject({ line: "Meera +1 used · Paid by Anu", amount: "₹300.00", tone: "neutral" });
  });

  it("derives Cookpool-only balances strictly from Cookpool activity (CK-7)", () => {
    const view = cookpoolBalancesView(list, ME, balances.people, [{ splitecoUserId: "sub_anu", upiId: "anu@okaxis" }]);
    // Rahul owes Anu ₹80 (used), Anu owes Rahul ₹60 (theyUsed) => net -₹20 with Anu; Meera & Dev are ₹0
    expect(view.rows.map((r) => [r.name, r.net, r.upiId])).toEqual([
      ["Anu", -20, "anu@okaxis"],
      ["Meera", 0, null],
      ["Dev", 0, null],
    ]);
    expect([view.owedToYou, view.youOwe, view.openCount]).toEqual([0, 20, 1]);
  });
});
