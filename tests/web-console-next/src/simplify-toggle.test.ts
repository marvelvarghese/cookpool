import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { withSimplify } from "@/components/kitchen/simplify-toggle";

// Simplify debts moves the moment it is tapped: the cached group detail
// flips first, the save runs behind it, a failure flips it back, and a second
// tap during a save is ignored. It used to wait for the save and every Money
// read before the switch moved (the owner, 2026-11-26: "very slow").

const APP = `${cwd()}/../../apps/web-console-next/src/components`;
const read = (p: string) => readFileSync(`${APP}/${p}`, "utf8");

describe("Simplify debts is instant", () => {
  it("flips only the setting in the cached group", () => {
    const detail = { group: { id: "g1", name: "Flat 4B" }, settings: { simplifyDebts: true, other: 1 } };
    const next = withSimplify(detail, false);
    expect(next.settings).toEqual({ simplifyDebts: false, other: 1 });
    expect(next.group).toBe(detail.group);
    expect(detail.settings.simplifyDebts).toBe(true); // the old one is kept for the undo
  });

  it("the hook writes the cache before the save, and undoes it on failure", () => {
    const src = read("kitchen/simplify-toggle.ts");
    const optimistic = src.indexOf("qc.setQueryData(key, (d");
    const save = src.indexOf("await client.spliteco.setGroupSettings");
    expect(optimistic).toBeGreaterThan(0);
    expect(save).toBeGreaterThan(optimistic);
    expect(src).toContain("qc.setQueryData(key, before)");
    expect(src).toMatch(/if \(!groupId \|\| pending\.current\) return "ignored"/);
  });

  it.each([["kitchen/canvas-money-ui.tsx"], ["kitchen/money-manage-ui.tsx"]])("%s uses it, and never awaits the save before the switch moves", (file) => {
    const src = read(file);
    expect(src).toContain("useSimplifyToggle(");
    expect(src).not.toMatch(/await (wrap\(\(\) => )?client\.spliteco\.setGroupSettings\([^)]*simplifyDebts/);
  });

  it("a busy toggle ignores taps", () => {
    const kit = read("canvas/kit.tsx");
    const toggle = kit.slice(kit.indexOf("export function CanvasToggle("), kit.indexOf("\n}\n", kit.indexOf("export function CanvasToggle(")));
    expect(toggle).toContain("aria-busy={busy || undefined}");
    expect(toggle).toContain("if (!busy) onChange(!checked)");
  });

  it("the group page reads its plan again after the switch", () => {
    const src = read("kitchen/canvas-group-ui.tsx");
    const flip = src.slice(src.indexOf("const flip = async"), src.indexOf("};", src.indexOf("const flip = async")));
    expect(flip).toContain("plan.reload()");
  });
});
