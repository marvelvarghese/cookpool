import * as React from "react";
import { existsSync, readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import type { SplitecoGroupResponse, SplitecoGroupSummary, SplitecoPersonBalance } from "@saas/contracts/spliteco";
import {
  balanceCard,
  groupPayment,
  groupRows,
  owedIn,
  paidToast,
  payHint,
  personHead,
  personPayment,
  personRows,
  saveLabel,
  settleRows,
  settleSubtitle,
} from "@web-console-next/components/kitchen/canvas-money";
import { BalanceCard, DetailHead, MoneyRow, MoneyTitle, PayForm, SettlePick } from "@web-console-next/components/kitchen/canvas-money-views";

// cookpool-canvas CV-10: Money, exactly the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const none = () => undefined;
const ME = "usr_me";

const person = (over: Partial<SplitecoPersonBalance> & { subjectId: string; name: string }): SplitecoPersonBalance => ({
  balances: [],
  settled: true,
  groups: [],
  plans: [],
  upiVpa: null,
  lastRemindedAt: null,
  ...over,
});
const ANU = person({
  subjectId: "usr_anu",
  name: "Anu",
  settled: false,
  balances: [{ currency: "INR", amountMinor: 60000 }],
  groups: [{ groupId: "org_flat", groupName: "Flat 4B", kind: "kitchen", madeIn: "cookpool", currency: "INR", amountMinor: 60000, buckets: { kitchen: 60000, other: 0 } }],
});
const JOEL = person({
  subjectId: "usr_joel",
  name: "Joel",
  settled: false,
  balances: [{ currency: "INR", amountMinor: -22000 }],
  groups: [
    { groupId: "org_flat", groupName: "Flat 4B", kind: "kitchen", madeIn: "cookpool", currency: "INR", amountMinor: -12000, buckets: { kitchen: -12000, other: 0 } },
    { groupId: "org_chai", groupName: "Office chai", kind: "other", madeIn: "spliteco", currency: "INR", amountMinor: -10000, buckets: null },
  ],
} as never);
const SANA = person({ subjectId: "usr_sana", name: "Sana" });

const summary = (id: string, name: string, myBalanceMinor: number, memberCount = 4, madeIn: "cookpool" | "spliteco" = "cookpool"): SplitecoGroupSummary =>
  ({ id, name, kind: "kitchen", madeIn, role: "builder", currency: "INR", memberCount, myBalanceMinor, myPlan: [], myBuckets: null }) as SplitecoGroupSummary;

const FLAT = {
  group: summary("org_flat", "Flat 4B", 150000),
  members: [{ subjectId: ME, name: "Rahul", role: "owner" }, { subjectId: "usr_anu", name: "Anu", role: "builder" }, { subjectId: "usr_joel", name: "Joel", role: "builder" }],
  people: [],
  plan: [
    { fromSubjectId: "usr_anu", toSubjectId: ME, amountMinor: 60000 },
    { fromSubjectId: ME, toSubjectId: "usr_joel", amountMinor: 22000 },
    { fromSubjectId: "usr_joel", toSubjectId: "usr_anu", amountMinor: 15000 },
  ],
} as unknown as SplitecoGroupResponse;

describe("the Money screen", () => {
  it("draws Money in 26/800, and Join and + New on the Groups side only", () => {
    expect(html(React.createElement(MoneyTitle, { groups: false, onJoin: none, onNew: none }))).not.toContain("+ New");
    const out = html(React.createElement(MoneyTitle, { groups: true, onJoin: none, onNew: none }));
    expect(out).toContain('text-[26px] font-extrabold tracking-[-0.02em]">Money<');
    expect(out).toContain(">Join<");
    expect(out).toContain("bg-primary px-3.5 text-[14px] font-extrabold text-primary-foreground\">+ New<");
  });

  it("adds up the balance card from everyone in the main currency", () => {
    expect(balanceCard([ANU, JOEL, SANA], "INR")).toEqual({ label: "OVERALL, YOU GET BACK", net: "₹380", get: "₹600", owe: "₹220", also: null });
    expect(balanceCard([JOEL], "INR").label).toBe("OVERALL, YOU OWE");
    expect(balanceCard([], "INR").label).toBe("OVERALL, ALL SETTLED");
    expect(balanceCard([person({ subjectId: "u", name: "T", balances: [{ currency: "USD", amountMinor: 1200 }] })], "INR").also).toBe("Also +$12");
  });

  it("draws the card 176 tall at radius 28 with the 44/800 figure and the floating coins", () => {
    const out = html(React.createElement(BalanceCard, { view: balanceCard([ANU, JOEL], "INR") }));
    expect(out).toContain("h-[176px] overflow-hidden rounded-[28px] bg-card p-5");
    expect(out).toContain(">OVERALL, YOU GET BACK<");
    expect(out).toContain("text-[44px] font-extrabold");
    expect(out).toContain(">YOU GET<");
    expect(out).toContain(">YOU OWE<");
    expect(out).toContain("cv-float");
    expect(out).toContain('data-food-icon="coins"');
  });

  it("uses the kit's People | Groups switch", () => {
    const ui = read("components/kitchen/canvas-money-ui.tsx");
    expect(ui).toContain('<CanvasSegmented label="Money" options={[{ value: "people", label: "People" }, { value: "groups", label: "Groups" }]}');
  });

  it("words each person and group as the board does", () => {
    expect(personRows([ANU, JOEL, SANA]).map((r) => [r.name, r.sub, r.amount, r.word, r.tone])).toEqual([
      ["Anu", "Flat 4B", "₹600", "gets you", "get"],
      ["Joel", "Flat 4B, Office chai", "₹220", "you owe", "owe"],
      ["Sana", "All settled", "", "settled", "plain"],
    ]);
    expect(groupRows([summary("org_flat", "Flat 4B", 150000), summary("org_chai", "Office chai", -22000, 9, "spliteco")]).map((r) => [r.sub, r.amount, r.word, r.icon])).toEqual([
      ["4 people · kitchen", "₹1,500", "gets you", "house"],
      ["9 people", "₹220", "you owe", "chai"],
    ]);
  });

  it("draws a row 68 tall at radius 20, the 48 tile, 16/800 and the amount in its colour", () => {
    const out = html(React.createElement(MoneyRow, { row: personRows([JOEL])[0]!, onOpen: none }));
    expect(out).toContain("h-[68px] w-full items-center gap-3.5 rounded-[20px] px-2");
    expect(out).toContain("width:48px;height:48px");
    expect(out).toContain('text-[16px] font-extrabold">Joel<');
    expect(out).toContain('text-[hsl(var(--cp-owe))]">₹220<');
  });
});

describe("a person or a group grows out of its row", () => {
  it("opens a CanvasMorph from the tapped row", () => {
    const ui = read("components/kitchen/canvas-money-ui.tsx");
    expect(ui).toContain("from: morphFromElement(el)");
    expect(ui).toContain('<CanvasMorph open={!!detail} from={detail?.from ?? null} label="Details" onClose={() => setDetail(null)}>');
  });

  it("heads the page with the 72 tile, the 40/800 amount, and Remind or Later beside Settle up", () => {
    const h = personHead(JOEL);
    expect(h).toEqual({ name: "Joel", amount: "₹220", word: "you owe", tone: "owe", second: "Later" });
    expect(personHead(ANU).second).toBe("Remind");
    const out = html(React.createElement(DetailHead, { name: "Joel", icon: null, amount: h.amount, word: h.word, tone: h.tone, onBack: none }));
    expect(out).toContain("h-[250px] flex-col bg-card p-5");
    expect(out).toContain("h-[72px] w-[72px] items-center justify-center rounded-[24px]");
    expect(out).toContain("text-[40px] font-extrabold");
    expect(out).toContain('aria-label="Back"');
  });

  it("keeps a group's Simplify debts and Manage", () => {
    const ui = read("components/kitchen/canvas-money-ui.tsx");
    expect(ui).toContain('<CanvasToggle label="Simplify debts"');
    // Saved through the shared, instant hook (simplify-toggle.ts), on the open group.
    expect(ui).toContain("useSimplifyToggle(g?.group.id ?? null)");
    expect(read("components/kitchen/simplify-toggle.ts")).toContain("client.spliteco.setGroupSettings(groupId, { simplifyDebts: on }");
    expect(ui).toContain('second="Manage"');
  });
});

describe("Settle up", () => {
  it("says whether the group's debts are simplified", () => {
    expect(settleSubtitle("Flat 4B", true)).toBe("Flat 4B · debts simplified");
    expect(settleSubtitle("Flat 4B", false)).toBe("Flat 4B · who owes whom");
  });

  it("suggests the group's plan, yours first, then the others'", () => {
    const { mine, others } = settleRows(FLAT, ME);
    expect(mine.map((r) => [r.text, r.sub, r.amount])).toEqual([["Anu pays you", "owes you", "₹600"], ["You pay Joel", "you owe", "₹220"]]);
    expect(others.map((r) => r.text)).toEqual(["Joel pays Anu"]);
    const out = html(React.createElement(SettlePick, { mine, others, onPick: none, onCustom: none }));
    expect(out).toContain(">YOURS<");
    expect(out).toContain(">OTHERS IN THE GROUP<");
    expect(out).toContain(">Record a different payment<");
    expect(html(React.createElement(SettlePick, { mine: [], others: [], onPick: none, onCustom: none }))).toContain("✓ You&#x27;re all settled here");
  });

  it("hints what is left, clears it, or flips who owes", () => {
    const owed = owedIn(FLAT.plan, ME, "usr_joel");
    expect(owed).toBe(22000);
    const h = (amountMinor: number, from = "You", to = "Joel", o = owed) => payHint({ from, to, owedMinor: o, amountMinor, currency: "INR" }).text;
    expect(h(0)).toBe("You owe ₹220");
    expect(h(10000)).toBe("₹120 still owed after this");
    expect(h(22000)).toBe("✓ Clears it");
    expect(h(30000)).toBe("₹80 extra · flips who owes");
    expect(h(100, "Anu", "You", 0)).toBe("Anu doesn’t owe you here");
  });

  it("labels the button as the board does", () => {
    const l = (o: Partial<Parameters<typeof saveLabel>[0]>) => saveLabel({ amountMinor: 22000, same: false, method: "upi", upiApp: true, upiOpened: false, currency: "INR", ...o });
    expect(l({ amountMinor: 0 })).toBe("Type an amount");
    expect(l({ same: true })).toBe("Pick two people");
    expect(l({})).toBe("Pay ₹220 with UPI");
    expect(l({ upiOpened: true })).toBe("I paid ₹220");
    expect(l({ method: "cash", upiApp: false })).toBe("Record ₹220 · Cash");
    expect(l({ method: "bank", upiApp: false })).toBe("Record ₹220 · Bank");
  });

  it("draws Record a payment: FROM ⇄ TO, the 54/800 amount, UPI | Cash | Bank and the note", () => {
    const out = html(React.createElement(PayForm, {
      from: "You", to: "Joel", amount: "220", currencySymbol: "₹", hint: { text: "✓ Clears it", tone: "get" }, allLabel: null, method: "upi", note: "", upiNote: true,
      onPickFrom: none, onPickTo: none, onSwap: none, onAmount: none, onAll: none, onMethod: none, onNote: none,
    }));
    for (const t of [">FROM<", ">TO<", "You ▾", "Joel ▾", 'aria-label="Swap who paid"', "text-[54px] font-extrabold", ">UPI<", ">Cash<", ">Bank<", 'placeholder="Note · optional"', "Come back and tap “I paid”."]) expect(out).toContain(t);
    expect(out).toContain('role="radio" aria-checked="true"');
  });

  it("records anyone's payment on trust, naming who paid (TM-14, TM-20)", () => {
    expect(groupPayment("org_flat", ME, "usr_joel", 22000, "upi", ME, "")).toEqual([{ groupId: "org_flat", fromSubjectId: ME, toSubjectId: "usr_joel", amountMinor: 22000, method: "upi", note: null }]);
    expect(groupPayment("org_flat", "usr_joel", "usr_anu", 15000, "cash", ME, " rent ")).toEqual([
      { groupId: "org_flat", fromSubjectId: "usr_joel", toSubjectId: "usr_anu", amountMinor: 15000, method: "cash", note: "rent", onBehalf: true },
    ]);
    expect(paidToast("Joel", "Anu", 15000, "INR")).toBe("Joel paid Anu ₹150");
    expect(paidToast("You", "Joel", 22000, "INR")).toBe("You paid Joel ₹220");
    expect(paidToast("Anu", "You", 60000, "INR")).toBe("Anu paid you ₹600");
  });

  it("spreads a payment to a person over your groups, and takes theirs as one received payment", () => {
    expect(personPayment(JOEL, ME, ME, 22000, "bank", "INR", "").map((r) => [r.groupId, r.amountMinor])).toEqual([["org_flat", 12000], ["org_chai", 10000]]);
    expect(personPayment(JOEL, ME, ME, 25000, "bank", "INR", "").map((r) => [r.groupId, r.amountMinor])).toEqual([["org_flat", 15000], ["org_chai", 10000]]);
    const got = personPayment(ANU, ME, "usr_anu", 60000, "cash", "INR", "");
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ received: true, fromSubjectId: "usr_anu", toSubjectId: ME, amountMinor: 60000, method: "cash" });
  });
});

describe("what CV-10 replaced", () => {
  it("deletes the pre-canvas Money pieces", () => {
    for (const f of ["components/kitchen/money-native-ui.tsx", "components/kitchen/kitchen-settle-ui.tsx", "components/kitchen/spliteco-theme.ts"]) expect(existsSync(`${src}/${f}`)).toBe(false);
  });

  it("routes every Money address to the canvas screen", () => {
    for (const f of ["app/(kitchen)/money/page.tsx", "app/(kitchen)/money/people/page.tsx", "app/(kitchen)/money/people/[subjectId]/page.tsx", "app/(kitchen)/money/settle/page.tsx"]) {
      expect(read(f)).toContain("<CanvasMoney");
      expect(read(f)).toContain("useNewFrameOnly(");
    }
  });

  it("uses tokens only", () => {
    for (const f of ["components/kitchen/canvas-money-ui.tsx", "components/kitchen/canvas-money-views.tsx", "components/kitchen/canvas-money.ts"]) expect(read(f)).not.toMatch(/#[0-9A-Fa-f]{3,6}\b/);
  });
});
