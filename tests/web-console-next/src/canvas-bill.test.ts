import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import type { StaplePantry } from "@saas/contracts/kitchen";
import { billSaveLabel, billStatus, billToast, groupLine, methodName, personLine } from "@web-console-next/components/kitchen/canvas-bill";
import { SPLIT_WAYS, initialExpenseForm, previewExpense } from "@web-console-next/components/kitchen/expense-form";
import { boughtSaveLabel, defaultGoesTo, goesToHow, rowTag, runDests, splitChoices, steppedQty, type RunRow } from "@web-console-next/components/kitchen/list-run";
import { NEW_FRAME_BILL_HREF, tabBarHidden } from "@web-console-next/components/kitchen/nav";
import { CanvasChoiceRows, CanvasPickRow } from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-11: Paid a bill and What did you buy, the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("Paid a bill (CV-11)", () => {
  const people = ["usr_me", "usr_anu", "usr_dev", "usr_sam"];
  const names = new Map([["usr_anu", "Anu"], ["usr_dev", "Dev"], ["usr_sam", "Sam"]]);
  const form = { ...initialExpenseForm(people, "usr_me"), amount: "600", title: "Dinner" };

  it("opens Equally, and has the board's five ways", () => {
    expect(form.mode).toBe("equal");
    expect(SPLIT_WAYS.map((w) => w.label)).toEqual(["Equally", "By exact amounts", "By percent", "By shares", "By use"]);
    expect(methodName("use")).toBe("By use · into the pantry");
  });

  it("says the split's status as the board does", () => {
    expect(billStatus(form, people, 60000, "INR")).toEqual({ text: "4 people · ₹150 each", ok: true });
    expect(billStatus({ ...form, mode: "exact", exact: { usr_me: "400" } }, people, 60000, "INR")).toEqual({ text: "₹200 left to give", ok: false });
    expect(billStatus({ ...form, mode: "percent", percent: { usr_me: "50", usr_anu: "50" } }, people, 60000, "INR")).toEqual({ text: "✓ 100%", ok: true });
    expect(billStatus({ ...form, mode: "shares" }, people, 60000, "INR").text).toBe("4 shares · ₹150 a share");
    expect(billStatus({ ...form, included: {} }, people, 60000, "INR")).toEqual({ text: "Pick who is in", ok: false });
  });

  it("labels each person and the one Save", () => {
    const preview = previewExpense(form, people, "INR");
    expect(personLine(preview.people[0]!, { meId: "usr_me", payerId: "usr_me", names, currency: "INR" })).toEqual({ name: "You · paid", share: "Your share ₹150" });
    expect(personLine(preview.people[1]!, { meId: "usr_me", payerId: "usr_me", names, currency: "INR" }).share).toBe("Owes ₹150");
    const status = billStatus(form, people, preview.totalMinor, "INR");
    expect(billSaveLabel(preview, "equal", status, "INR")).toBe("Save · ₹600 split equally");
    const empty = previewExpense({ ...form, amount: "" }, people, "INR");
    expect(billSaveLabel(empty, "equal", status, "INR")).toBe("Type the amount");
    expect(billToast(60000, "Flat 4B", "INR")).toBe("₹600 split in Flat 4B");
    expect(groupLine("Flat 4B", 4)).toBe("Flat 4B · 4 people");
  });

  it("is one screen with the In / Paid by / Split rows, and the + goes straight in", () => {
    const ui = read("components/kitchen/canvas-bill-ui.tsx");
    for (const s of ['label="In"', 'label="Paid by"', 'label="Split"', 'title="How to split"', 'title="Which group?"', 'title="Who paid?"', "What was it for?"]) expect(ui).toContain(s);
    expect(read("app/(kitchen)/groups/[orgSlug]/expense/page.tsx")).toContain("if (newFrame()) return <CanvasBill");
    expect(read("app/(kitchen)/layout.tsx")).toContain("router.push(NEW_FRAME_BILL_HREF)");
    expect(tabBarHidden(true, NEW_FRAME_BILL_HREF)).toBe(true);
    expect(tabBarHidden(false, NEW_FRAME_BILL_HREF)).toBe(false);
  });

  it("draws the kit's pick rows and choice rows", () => {
    const row = html(React.createElement(CanvasPickRow, { label: "Split", value: "Equally", status: "4 people", statusTone: "get", onClick: () => {} }));
    expect(row).toContain("Split");
    expect(row).toContain("4 people");
    const rows = html(React.createElement(CanvasChoiceRows<string>, { label: "How to split", value: "a", options: [{ value: "a", label: "Equally" }, { value: "b", label: "By shares" }], onChange: () => {} }));
    expect(rows).toContain('aria-checked="true"');
    expect(rows).toContain('role="radiogroup"');
  });
});

describe("What did you buy (CV-11)", () => {
  const group: StaplePantry = { owner: { kind: "group", orgId: "org_1", name: "Flat 4B" }, currency: "INR", splitAmong: ["a", "b", "c", "d"], staples: [], items: [] } as unknown as StaplePantry;
  const mine: StaplePantry = { owner: { kind: "personal" }, currency: "INR", splitAmong: [], staples: [], items: [] } as unknown as StaplePantry;
  const pantries = [mine, group];
  const gKey = "org_1";
  const staple = { key: "s1", name: "Milk", origin: { kind: "staple", stapleId: "st_1", home: gKey, status: "low" }, dest: { kind: "staple" } } as unknown as RunRow;
  const extra = { key: "x1", name: "Eggs", origin: { kind: "extra" }, dest: { kind: "item", pantry: "personal" } } as unknown as RunRow;

  it("sets every line from Goes to and How to split", () => {
    expect(runDests([staple, extra], gKey, "use")).toEqual({ s1: { dest: { kind: "item", pantry: gKey } }, x1: { dest: { kind: "item", pantry: gKey } } });
    expect(runDests([staple, extra], gKey, "eq").s1).toEqual({ dest: { kind: "staple" } });
    expect(runDests([staple], gKey, "me").s1).toEqual({ dest: { kind: "item", pantry: "personal" } });
  });

  it("offers the board's three ways, Equally now only with an Always have line", () => {
    expect(splitChoices({ goesTo: gKey, pantries, rows: [staple], totalMinor: 40000, currency: "INR" }).map((c) => [c.label, c.caption])).toEqual([
      ["By who uses it", "Each pays for what they log or cook with"],
      ["Equally now", "4 people · ₹100 each"],
      ["Just me", "Nobody owes you for this"],
    ]);
    expect(splitChoices({ goesTo: gKey, pantries, rows: [extra], totalMinor: 0, currency: "INR" }).map((c) => c.value)).toEqual(["use", "me"]);
    expect(goesToHow(gKey, "use")).toBe("Split by who uses it");
    expect(goesToHow("personal", "use")).toBe("Only you");
  });

  it("steps amounts, tags lines and labels the save", () => {
    expect(steppedQty(1000000, "kg", 1)).toBe("1.5");
    expect(steppedQty(200000, "g", -1)).toBe("100");
    expect(steppedQty(100000, "g", -1)).toBe("100");
    expect(rowTag({ removable: false, matched: false }, false).text).toBe("✓ On your To buy list");
    expect(rowTag({ removable: true, matched: false }, true).text).toBe("From the receipt");
    expect(rowTag({ removable: true, matched: false }, false).text).toBe("Added by you");
    expect(boughtSaveLabel(5, "₹412")).toBe("Add 5 items · ₹412");
    expect(boughtSaveLabel(0, "₹0")).toBe("Scan or add what you bought");
    expect(defaultGoesTo([staple], pantries)).toBe(gKey);
  });

  it("is the board's screen: Scan the receipt first, Add an item, Goes to, Paid by, How to split", () => {
    const ui = read("components/kitchen/list-run-ui.tsx");
    const order = [">Scan the receipt<", 'placeholder="Add an item"', 'label="Goes to"', 'label="Paid by"', ">How to split<"].map((s) => ui.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("keeps a line's own destination over the run's Goes to", () => {
    const ui = read("components/kitchen/list-run-ui.tsx");
    expect(ui).toContain('title="This one goes to"');
    expect(ui).toContain("...(lineDest[r.key] ? { dest: lineDest[r.key] } : {})");
    expect(ui).toContain("` → ${away}`");
    expect(ui).toContain("Same as the run");
  });
});
