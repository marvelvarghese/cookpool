import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { PORTION_SERVING, claimCount, portionsLeft, servingAmount, servingOf, servingText } from "@web-console-next/components/kitchen/dish";

// cookpool-masala TM-9: a dish reads in its own measure, and is claimed in any amount of it.
const bowl = servingOf({ servingWord: "bowl", servingPerHalfMilli: 500 });
const piece = servingOf({ servingWord: "piece", servingPerHalfMilli: 1000 });
const grams = servingOf({ servingWord: "g", servingPerHalfMilli: 50_000 });

describe("a dish's serving (TM-9)", () => {
  it("is half portions for a dish that names none, exactly as before", () => {
    expect(servingOf(null)).toBe(PORTION_SERVING);
    expect(servingOf({})).toBe(PORTION_SERVING);
    expect(servingText(1)).toBe("½ portion");
    expect(servingText(3)).toBe("1½ portions");
    expect(portionsLeft({ portionsHalf: 8 }, { unclaimedHalf: 3, over: false }).text).toBe("1½ of 4 left");
  });

  it("reads bowls, pieces and grams in their own steps", () => {
    expect(servingText(1, bowl)).toBe("½ bowl");
    expect(servingText(3, bowl)).toBe("1½ bowls");
    expect(servingText(1, piece)).toBe("1 piece");
    expect(servingText(4, piece)).toBe("4 pieces");
    expect(servingText(3, grams)).toBe("150 g");
    expect(servingAmount(16, grams)).toBe("800");
  });

  it("counts what is left and what was had in the measure", () => {
    expect(portionsLeft({ portionsHalf: 12, servingWord: "bowl", servingPerHalfMilli: 500 }, { unclaimedHalf: 7, over: false }).text).toBe("3½ of 6 bowls left");
    expect(claimCount({ portionsHalf: 16, servingWord: "g", servingPerHalfMilli: 50_000 }, { claimedHalf: 4, over: false }).text).toBe("200 of 800 g had");
  });

  it("lets the cook pick the measure, and lists open dishes on Home and Kitchen", () => {
    const cook = readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/cook/page.tsx`, "utf8");
    expect(cook).toContain('role="radiogroup" aria-label="Served by"');
    expect(cook).toContain('...(servingWord !== "portion" ? { servingWord } : {})');
    const dish = readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/dishes/[dishRef]/page.tsx`, "utf8");
    expect(dish.match(/serving=\{servingOf\(dish\)\}/g)).toHaveLength(2);
    for (const f of ["new-home-ui.tsx", "pantry-new-ui.tsx"]) {
      expect(readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/${f}`, "utf8")).toContain("<UpForGrabs meId={meId} names={names} />");
    }
  });
});
