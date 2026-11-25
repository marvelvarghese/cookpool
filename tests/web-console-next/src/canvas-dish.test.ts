import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import type { KitchenDish } from "@saas/contracts/kitchen";
import { costOf, dishBar, dishHeadLine, dishStatus, eachOf, finalizeLabel, hadRows, leftoversRow, myHad, postedText, rowAmount } from "@web-console-next/components/kitchen/canvas-dish";
import type { WhoRow } from "@web-console-next/components/kitchen/dish";

// cookpool-canvas CV-8: a posted dish to claim, exactly the Main board's dish page.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

// The board's Kheer: 6 bowls (12 half-bowls), ₹108, Meera 1, Rohit 1½.
const KHEER = {
  id: "dsh_1",
  cook: "usr_meera",
  orgId: "org_flat",
  name: "Kheer",
  portionsHalf: 12,
  totalMinor: 10_800,
  currency: "INR",
  state: "open",
  splitMode: "claims",
  servingWord: "bowl",
  servingPerHalfMilli: 500,
  shares: [],
} as unknown as KitchenDish;

const row = (subjectId: string, label: string, half: number, o: Partial<WhoRow> = {}): WhoRow =>
  ({ subjectId, label, isMe: false, isCook: false, half, exactMinor: null, amountMinor: null, by: null, note: "", ...o }) as WhoRow;
const ROWS = [row("usr_meera", "Meera", 2, { isCook: true }), row("usr_rohit", "Rohit", 3), row("usr_me", "You", 0, { isMe: true })];
const SPLIT = { unclaimedHalf: 7, unclaimedMinor: 6_300, over: false };

describe("the dish page's words (CV-8)", () => {
  it("the header: status pill, and group · total · each in the dish's measure", () => {
    expect(dishStatus(KHEER, false, "Meera")).toEqual({ label: "COOKED BY MEERA", done: false });
    expect(dishStatus(KHEER, true, "You").label).toBe("OPEN · PEOPLE CLAIM");
    expect(dishStatus({ ...KHEER, splitMode: "assign" } as KitchenDish, true, "You").label).toBe("SPLIT");
    expect(dishStatus({ ...KHEER, state: "finalized" } as KitchenDish, true, "You")).toEqual({ label: "FINALIZED", done: true });
    expect(eachOf(KHEER)).toBe("₹18.00 a bowl");
    expect(dishHeadLine(KHEER, "Flat 4B")).toBe("Flat 4B · ₹108.00 · ₹18.00 a bowl");
    expect(eachOf({ ...KHEER, servingWord: "g", servingPerHalfMilli: 50_000, portionsHalf: 16, totalMinor: 9_600 } as KitchenDish)).toBe("₹12.00 per 100 g");
  });

  it("the portions-left bar by person: one segment each, as wide as their share", () => {
    const bar = dishBar(KHEER, SPLIT, ROWS);
    expect(bar.left).toBe("3½ bowls of 6 bowls left");
    expect(bar.of).toBe("2 people");
    expect(bar.segs.map((s) => [s.key, s.width])).toEqual([
      ["usr_meera", `${(2 * 100) / 12}%`],
      ["usr_rohit", "25%"],
    ]);
    expect(bar.segs.every((s) => s.color.startsWith("hsl(var(--"))).toBe(true);
    expect(dishBar({ ...KHEER, state: "finalized" } as KitchenDish, SPLIT, ROWS).left).toBe("All settled");
  });

  it("How much did you have: − n + in the dish's measure, and its cost", () => {
    expect(myHad(KHEER, 3)).toEqual({ value: "1½", unit: "bowls", cost: "₹27.00" });
    expect(myHad(KHEER, 0)).toEqual({ value: "0", unit: "bowls", cost: "₹0.00" });
    expect(costOf(KHEER, 2)).toBe("₹18.00");
  });

  it("the rows with their cost, and leftovers", () => {
    expect(hadRows(ROWS).map((r) => r.label)).toEqual(["Meera", "Rohit"]);
    expect(rowAmount(KHEER, ROWS[1]!, false)).toEqual({ text: "₹27.00", owed: false });
    expect(rowAmount({ ...KHEER, state: "finalized" } as KitchenDish, ROWS[1]!, true)).toEqual({ text: "owes you ₹27.00", owed: true });
    expect(leftoversRow(KHEER, SPLIT, false, "Meera")).toEqual({ portions: "3½ bowls", who: "still up for grabs", amount: "₹63.00" });
    expect(leftoversRow({ ...KHEER, state: "finalized" } as KitchenDish, SPLIT, true, "Meera")?.who).toBe("kept by you");
    expect(leftoversRow(KHEER, { ...SPLIT, unclaimedHalf: 0 }, false, "Meera")).toBeNull();
  });

  it("Finalize is the cook's; a member's button is Done with what they had", () => {
    expect(finalizeLabel(KHEER, true, 0)).toBe("Finalize · split ₹108.00 by what each had");
    expect(finalizeLabel({ ...KHEER, state: "finalized" } as KitchenDish, true, 0)).toBe("Finalized · in Money");
    expect(finalizeLabel(KHEER, false, 2)).toBe("Done · 1 bowl · ₹18.00");
    expect(finalizeLabel(KHEER, false, 0)).toBe("Done");
  });

  it("posting lands with the board's toast", () => {
    expect(postedText({ name: "Kheer", groupName: "Flat 4B", shared: true, recipeSaved: true })).toBe("Kheer posted to Flat 4B · recipe saved");
    expect(postedText({ name: "Kheer", groupName: null, shared: false, recipeSaved: false })).toBe("Kheer cooked");
  });
});

describe("the page is the board's (CV-8)", () => {
  const ui = read("components/kitchen/canvas-dish-ui.tsx");
  const page = read("app/(kitchen)/dishes/[dishRef]/page.tsx");

  it("draws the header, bar, How much did you have, the rows, Leftovers and the button in order", () => {
    const order = ['aria-label="Back"', "status.label", "dishHeadLine(", "bar.left", "bar.segs", "HOW MUCH DID YOU HAVE?", 'aria-label="Less"', 'aria-label="More"', 'aria-label="Who had some"', "rowAmount(", ">Leftovers<", "finalizeLabel("];
    const at = order.map((t) => ui.lastIndexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(ui).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });

  it("the new frame renders it; Finalize only for the cook", () => {
    expect(page).toContain("if (newFrame()) {");
    expect(page).toContain("<CanvasDish");
    expect(page).toMatch(/isCook && isSplitOpen\(dish\)\) \{\s*return \{ onClick: \(\) => void actions\.finalize\(\)/);
  });

  it("the pre-canvas new-frame pieces are gone from the prod page", () => {
    const prod = page.slice(page.indexOf("if (newFrame()) {"));
    const prodOnly = prod.slice(prod.indexOf("\n  return (\n"));
    expect(prodOnly).not.toContain("<NextActionList");
    expect(prodOnly).not.toContain("<SaveAsRecipeButton");
    expect(prodOnly).not.toContain("<DishShareButton");
  });

  it("posting from the dish page lands on the posted dish, with the board's toast", () => {
    expect(read("components/kitchen/cook-session-screen.tsx")).toContain("router.push(dishHref(out.dish.id))");
    expect(read("components/kitchen/canvas-cook-ui.tsx")).toContain("postedText(");
  });
});
