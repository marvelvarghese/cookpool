import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { KS_PROFILE_HREF, KS_SETTINGS_ROWS } from "@web-console-next/components/ks/settings";
import { KS_PROFILE_PATH, KS_YOU_PAGES, ksProfileSections, ksProfileStats, ksProfileSubline } from "@web-console-next/components/ks/profile";

const APP = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => new TextDecoder().decode(readFileSync(`${APP}/${p}`));

describe("KS-15 Profile page", () => {
  it("is where the Settings sheet's profile card goes", () => {
    expect(KS_PROFILE_HREF).toBe(KS_PROFILE_PATH);
    expect(KS_SETTINGS_ROWS.some((r) => r.href === KS_PROFILE_PATH)).toBe(true);
  });

  it("carries every feature of the old You", () => {
    const ids = ksProfileSections({ aiOn: true }).flatMap((s) => s.rows.map((r) => r.id));
    for (const id of ["edit", "name", "cooks", "groups", "community", "explore", "notifications", "install", "appearance", "ai", "assistants", "blocked", "help", "privacy", "spliteco"]) {
      expect(ids).toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("drops AI while the cooking AI is off", () => {
    const ids = ksProfileSections({ aiOn: false }).flatMap((s) => s.rows.map((r) => r.id));
    expect(ids).not.toContain("ai");
    expect(ids).toContain("assistants");
  });

  it("links each old You page", () => {
    const hrefs = ksProfileSections({ aiOn: true }).flatMap((s) => s.rows.map((r) => r.href));
    for (const h of Object.values(KS_YOU_PAGES)) expect(hrefs).toContain(h);
  });

  it("shows stats and the subline", () => {
    expect(ksProfileStats({ cooked: 3, recipes: null, groups: 2 })).toEqual([
      { value: "3", label: "dishes cooked" },
      { value: "–", label: "recipes" },
      { value: "2", label: "groups" },
    ]);
    expect(ksProfileSubline("meera", "m@x.com")).toBe("@meera");
    expect(ksProfileSubline(null, "m@x.com")).toBe("m@x.com");
    expect(ksProfileSubline(null, null)).toBe("");
  });

  it("builds /you and every /you page from the KS kit, not the canvas You", () => {
    expect(read("app/(kitchen)/you/page.tsx")).toContain("KsProfilePage");
    for (const d of ["ai", "assistants", "blocked", "cooks", "notifications", "profile", "settings"]) {
      const src = read(`app/(kitchen)/you/${d}/page.tsx`);
      expect(src).toContain("@/components/ks/profile-ui");
      expect(src).not.toContain("canvas-you-ui");
    }
    const ui = read("components/ks/profile-ui.tsx");
    expect(ui).toContain("KsTabScreen");
    expect(ui).toContain("KsStickyHeader");
    expect(ui).not.toContain("../canvas/kit");
  });
});
