import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { cleanDisplayName, NAME_MAX } from "@/components/kitchen/display-name";
import { firstRunRedirect, needsName } from "@/components/kitchen/first-run-name";
import { parseItemRef, PERSONAL_PANTRY } from "@/components/kitchen/item-ref";
import { dishHref } from "@/components/kitchen/dish-path";
import { SESSION_PATH } from "@/components/kitchen/cook-session-path";
import { RECEIPT_SCAN_HREF } from "@/components/kitchen/receipt-scan-href";
import * as signIn from "@/components/kitchen/sign-in";
import * as pantry from "@/components/kitchen/pantry";

// cookpool-native NV-17: the code every tab shares no longer carries the
// cooking engine, the dish logic, "used it", the sign-in flow or the pantry's
// formatting. Each was there for one small name (an address, a key, a parser);
// those names now live alone, and their old modules re-export them.

const SRC = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${SRC}/${p}`, "utf8");

describe("the small pieces, alone and the same as before", () => {
  it("keeps every name where it was too", () => {
    expect(signIn.cleanDisplayName).toBe(cleanDisplayName);
    expect(signIn.NAME_MAX).toBe(NAME_MAX);
    expect(signIn.firstRunRedirect).toBe(firstRunRedirect);
    expect(signIn.needsName).toBe(needsName);
    expect(pantry.parseItemRef).toBe(parseItemRef);
    expect(pantry.PERSONAL_PANTRY).toBe(PERSONAL_PANTRY);
  });

  it("behaves as before", () => {
    expect(cleanDisplayName("  Asha   K ")).toBe("Asha K");
    expect(needsName({ displayName: "  " })).toBe(true);
    expect(parseItemRef("me:itm_abc")).toEqual({ kind: "personal", itemId: "itm_abc" });
    expect(parseItemRef("org:org_1:itm_2")).toEqual({ kind: "group", orgId: "org_1", itemId: "itm_2" });
    expect(parseItemRef("nope")).toBeNull();
    expect(dishHref("dsh 1")).toBe("/dishes/dsh%201");
    expect(SESSION_PATH).toBe("/cook/session");
    expect(RECEIPT_SCAN_HREF).toBe("/pantry/run?scan=1");
  });
});

describe("what every tab shares does not import the engines", () => {
  it.each([
    ["components/kitchen/transitions.ts", /from "\.\/cook-session"/],
    ["lib/sign-out.ts", /pantry-device"|long-prep-store"|cook-session-store"/],
    ["components/kitchen/you.ts", /from "\.\/sign-in"/],
    ["components/kitchen/home.ts", /from "\.\/dish"/],
    ["components/kitchen/back.ts", /from "\.\/pantry"/],
    ["components/kitchen/home-actions.ts", /from "\.\/receipt-run"/],
    ["components/kitchen/recipes-data.ts", /from "\.\/guided-steps"/],
    ["app/(kitchen)/layout.tsx", /from "@\/components\/kitchen\/sign-in"/],
  ])("%s", (file, banned) => expect(read(file)).not.toMatch(banned));

  it("the small modules import nothing heavy", () => {
    for (const f of ["components/kitchen/cook-session-path.ts", "components/kitchen/dish-path.ts", "components/kitchen/receipt-scan-href.ts", "components/kitchen/item-ref.ts", "lib/pantry-device-keys.ts", "lib/long-prep-key.ts"])
      expect(read(f)).not.toMatch(/from "\.\/(cook-session|dish|pantry|item-use|recipes|measures)"/);
  });

  it("Home's Resume strip is the cooking bar's light check, its body a chunk", () => {
    const parts = read("components/kitchen/new-home-parts-ui.tsx");
    expect(parts).not.toContain("cook-session-store");
    expect(parts).toContain('import("./resume-strip-body")');
    expect(parts).toContain("useHasCookSession(meId) ? <ResumeStripBody");
  });
});

describe("the report", () => {
  it("is regenerated from a NV17_MAPS build and kept in docs", () => {
    expect(read("../next.config.mjs")).toContain("productionBrowserSourceMaps: !!process.env.NV17_MAPS");
    const doc = read("../docs/bundle-report.md");
    expect(doc).toContain("## Shared by all four tabs");
    expect(doc).toContain("## Money's own");
  });
});
