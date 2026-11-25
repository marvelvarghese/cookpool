import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { CookStrip, KitchenGrid, type GridTile } from "@web-console-next/components/kitchen/kitchen-grid-ui";
import type { PantryRow } from "@web-console-next/components/kitchen/pantry-list";

// cookpool-masala TM-5: Kitchen's grid and its cook strip.
const row = (over: Partial<PantryRow>): PantryRow => ({ id: "itm_1", href: "/pantry/me:itm_1", name: "Toor dal", struck: false, levelText: "1 kg of 2 kg", ...over }) as PantryRow;
const html = (tiles: GridTile[]) => renderToStaticMarkup(React.createElement(KitchenGrid, { tiles, onPick: () => undefined }));

describe("the Kitchen grid (TM-5)", () => {
  it("draws a tile per item, three across, with its food icon, name and what is left", () => {
    const out = html([{ row: row({}), low: false, chip: null, pickable: true }, { row: row({ id: "itm_2", name: "Amul milk", levelText: "0.5 L" }), low: true, chip: null, pickable: true }]);
    expect(out).toContain("grid-cols-3");
    expect(out).toContain('data-food-icon="dal"');
    expect(out).toContain('data-food-icon="milk"');
    expect(out).toContain(">Toor dal<");
    expect(out).toContain(">1 kg of 2 kg<");
    expect((out.match(/data-low=""/g) ?? []).length).toBe(1);
  });

  it("rings a picked tile and puts its amount on a chip; the button says so", () => {
    const out = html([{ row: row({}), low: false, chip: "1 katori", pickable: true }]);
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain('data-pick-chip=""');
    expect(out).toContain(">1 katori<");
    expect(out).toContain("picked 1 katori");
  });

  it("opens the item when the tile can't be picked (an ask, nothing left, a viewer)", () => {
    const out = html([{ row: row({}), low: false, chip: null, pickable: false }]);
    expect(out).not.toContain("<button");
    expect(out).toContain('href="/pantry/me:itm_1"');
  });

  it("says how many dishes you can make, and opens cooking", () => {
    const strip = (can: number | null) => renderToStaticMarkup(React.createElement(CookStrip, { can }));
    expect(strip(4)).toContain("You can make 4 dishes");
    expect(strip(1)).toContain("You can make 1 dish");
    expect(strip(0)).toContain("Nothing to cook yet");
    expect(strip(null)).toContain("What can I cook?");
    expect(strip(4)).toContain('href="/cook"');
  });

  it("opens the cook list sheet when Kitchen hands it one (TM-7), as the board's cook list (CV-6)", () => {
    const out = renderToStaticMarkup(React.createElement(CookStrip, { can: 2, onOpen: () => undefined }));
    expect(out).toContain("<button");
    expect(out).toContain('aria-haspopup="dialog"');
    expect(out).not.toContain('href="/cook"');
    const sheet = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/cook-list-sheet-ui.tsx`, "utf8");
    expect(sheet).toContain('<CanvasPanel open={open} onClose={onClose} title="What can I cook?" height="86%">');
    const page = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/pantry-new-ui.tsx`, "utf8");
    expect(page).toContain("onOpen={() => setCookOpen(true)}");
    expect(page).toContain("<CookListSheet open={cookOpen} onClose={closeCook} onNeed={addNeed} />");
  });
});
