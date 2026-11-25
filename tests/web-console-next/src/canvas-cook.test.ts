import { existsSync, readFileSync } from "node:fs";
import { cwd } from "node:process";
import type { MyGroupBalance } from "@saas/contracts/kitchen";
import { addItemLine, blankSession, finishPlan, setName } from "@web-console-next/components/kitchen/cook-session";
import { sessionWithPicks } from "@web-console-next/components/kitchen/kitchen-sheets";
import { cookPageShows } from "@web-console-next/components/kitchen/cook-hub";
import {
  SERVED_BY,
  SPLIT_CHOICES,
  cookPostLabel,
  eachText,
  everyone,
  pickServing,
  sessionDish,
  stepMakes,
  whoAteDone,
  whoAteText,
  withDish,
} from "@web-console-next/components/kitchen/canvas-cook";
import { JUST_ME } from "@web-console-next/components/kitchen/dish-maker";
import { FLAT, ME, MEERA, PERSONAL_REF, groupRef, makeItem } from "./kitchen-pantry-fixtures";

// cookpool-canvas CV-7: the dish page, exactly the Main board's cook morph.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const NOW = new Date("2026-11-25T12:00:00.000Z");
const RICE = makeItem({ name: "Rice", pantry: groupRef(FLAT), unit: "kg", bought: "1", priceMinor: 12_000, paidBy: MEERA });
const EGGS = makeItem({ name: "Eggs", pantry: PERSONAL_REF, unit: "pcs", bought: "12", priceMinor: 8_400, paidBy: ME });
const GROUPS: MyGroupBalance[] = [{ ...FLAT, currency: "INR", balanceMinor: 0, role: "builder", memberCount: 4 }];

describe("the dish page's choices (CV-7)", () => {
  const s = setName(addItemLine(blankSession(NOW), RICE), "Egg fried rice");

  it("starts at the recipe's servings (2 halves blank), split now, you at one", () => {
    expect(sessionDish(s, ME)).toEqual({ servingWord: "portion", portionsHalf: 2, mode: "now", halves: { [ME]: 2 }, save: true });
    expect(withDish(s, ME, { mode: "claim" }).dish?.mode).toBe("claim");
  });

  it("Served by is the board's five, and grams start at 800 g", () => {
    expect(SERVED_BY).toEqual(["portion", "bowl", "plate", "piece", "g"]);
    const d = sessionDish(s, ME);
    expect(pickServing(d, "g")).toEqual({ servingWord: "g", portionsHalf: 16 });
    expect(pickServing({ ...d, servingWord: "g" }, "bowl")).toEqual({ servingWord: "bowl", portionsHalf: 8 });
    expect(pickServing(d, "bowl")).toEqual({ servingWord: "bowl" });
    expect(stepMakes(1, -1)).toBe(1);
  });

  it("Each is a serving's share, per 100 g for grams", () => {
    expect(eachText(15_600, "INR", { servingWord: "portion", portionsHalf: 8 })).toBe("₹39");
    expect(eachText(15_600, "INR", { servingWord: "piece", portionsHalf: 4 })).toBe("₹39");
    expect(eachText(9_600, "INR", { servingWord: "g", portionsHalf: 16 })).toBe("₹12/100g");
  });

  it("words Cook & post, How to split and Who ate as the board", () => {
    expect(cookPostLabel(FLAT.orgId, "Flat 4B", 15_600, "INR")).toBe("Cook & post to Flat 4B · ₹156");
    expect(cookPostLabel(JUST_ME, null, 15_600, "INR")).toBe("Cook · ₹156");
    expect(SPLIT_CHOICES.map((c) => c.label)).toEqual(["Split now", "Let them claim"]);
    const d = { servingWord: "portion" as const, portionsHalf: 8, mode: "now" as const, halves: { [ME]: 4, [MEERA]: 2 }, save: false };
    expect(whoAteText(d)).toEqual({ text: "2 people · 3 portions of 4 portions", over: false });
    expect(whoAteText({ ...d, portionsHalf: 4 }).over).toBe(true);
    expect(whoAteDone(d)).toBe("Done · shared out of 4 portions");
    expect(everyone([MEERA, ME], ME)).toEqual({ [ME]: 2, [MEERA]: 2 });
  });
});

describe("posting keeps the serving and the split (CV-7)", () => {
  const s = setName(addItemLine(blankSession(NOW), RICE), "Kheer");
  const base = { unticked: "all" as const, postTo: FLAT.orgId, halves: { [ME]: 2, [MEERA]: 2 }, roster: [MEERA, ME], meId: ME, save: false };

  it("Split now: Makes is the dish's size, never less than given out, with the shares", () => {
    const r = finishPlan(s, { ...base, portionsHalf: 12, servingWord: "bowl" }, { groups: GROUPS });
    if (!r.ok) throw new Error(r.problem.message);
    expect(r.plan.request).toMatchObject({ portionsHalf: 12, servingWord: "bowl", splitMode: "claims", orgId: FLAT.orgId });
    expect(r.plan.shares?.shares).toHaveLength(2);
    const small = finishPlan(s, { ...base, portionsHalf: 1 }, { groups: GROUPS });
    expect(small.ok && small.plan.request.portionsHalf).toBe(4);
  });

  it("Let them claim posts it with no shares, and a portion is never sent as its word", () => {
    const r = finishPlan(s, { ...base, portionsHalf: 8, servingWord: "portion", letClaim: true }, { groups: GROUPS });
    if (!r.ok) throw new Error(r.problem.message);
    expect(r.plan.shares).toBeNull();
    expect(r.plan.request.portionsHalf).toBe(8);
    expect(r.plan.request).not.toHaveProperty("servingWord");
  });
});

describe("the picks arrive on the dish page (CV-6 → CV-7)", () => {
  it("the tray's picks are the session's lines, and Cook with it goes to the session", () => {
    const s = sessionWithPicks(null, [{ item: RICE, qtyMilli: 250_000, measure: null }, { item: EGGS, qtyMilli: 2_000, measure: null }], NOW);
    expect(s.lines.map((l) => l.name)).toEqual(["Rice", "Eggs"]);
    expect(cookPageShows(true, "me:itm_1")).toBe("session");
    expect(cookPageShows(false, "me:itm_1")).toBe("dish-maker");
    const screen = read("components/kitchen/cook-session-screen.tsx");
    expect(screen).toContain("<CanvasCook");
    expect(read("app/(kitchen)/cook/page.tsx")).toContain("<CookWithItem");
  });
});

describe("the page is the board's (CV-7)", () => {
  const ui = read("components/kitchen/canvas-cook-ui.tsx");

  it("draws the header, the stats, Served by, the lines and the rows in the board's order", () => {
    const order = ["Save recipe", 'aria-label="Dish name"', 'aria-label="Cook again"', ">COST<", ">MAKES<", ">EACH<", ">SERVED BY<", "IN THE DISH ·", "+ From pantry", ">SHARE WITH<", ">HOW TO SPLIT<", ">WHO ATE HOW MUCH<", "cookPostLabel("];
    const at = order.map((t) => ui.lastIndexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("uses the board's sizes: 92 tile radius 30 floating, 58px Cook & post at radius 20, 44px line tiles", () => {
    expect(ui).toContain("tile={92}");
    expect(ui).toContain("cv-float");
    expect(ui).toContain("rounded-b-[32px]");
    expect(ui).toContain("h-[58px] w-full rounded-[20px] text-[17px] font-extrabold");
    expect(ui).toContain("tile={44}");
    expect(ui).toContain('title="Share with" height="62%"');
    expect(ui).toContain('title="Who ate" height="86%"');
    expect(ui).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it("the pre-canvas session pieces are gone", () => {
    const parts = read("components/kitchen/cook-session-ui.tsx");
    expect(parts).not.toContain("export function SessionHeader");
    expect(parts).not.toContain("export function SessionTopBar");
    expect(parts).not.toContain("AddItemButton");
    expect(existsSync(`${src}/components/kitchen/cook-tick-ui.tsx`)).toBe(false);
  });
});
