// cookpool-canvas CV-17 (people and account routes): /people/<id>, /u/<handle>,
// /community/search, /connect, /you/security, /money/group and /money/add-group
// render the canvas kit in the new frame, or land on the canvas screen that
// does their job. Every feature stays.

import { existsSync, readFileSync } from "node:fs";
import { cwd } from "node:process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasNote, CanvasPushedHeader, CanvasRowsList } from "@web-console-next/components/canvas/kit";
import { SplitecoGroupPicker, StartFromSplitecoRow } from "@web-console-next/components/kitchen/money-start-from-spliteco-ui";
import type { SplitecoGroupSummary } from "@saas/contracts/spliteco";

const root = `${cwd()}/../../apps/web-console-next/src`;
const read = (file: string) => readFileSync(`${root}/${file}`, "utf8");
const g = (id: string, name: string, over: Partial<SplitecoGroupSummary> = {}): SplitecoGroupSummary => ({
  id, name, kind: "trip", madeIn: "spliteco", role: "owner", currency: "INR", memberCount: 4, myBalanceMinor: 0, myPlan: [], myBuckets: null, ...over,
});

describe("the kit's new pieces", () => {
  it("the pushed header: round Back, the 24/800 title, its line, one action", () => {
    const html = renderToStaticMarkup(createElement(CanvasPushedHeader, { title: "@kabir", sub: "In Flat 4B with you", onBack: () => undefined, trailing: createElement("span", null, "⋯") }));
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("text-[24px] font-extrabold");
    expect(html).toContain("In Flat 4B with you");
    expect(html).toContain("⋯");
  });
  it("the rows list and the note", () => {
    expect(renderToStaticMarkup(createElement(CanvasRowsList, { label: "People", children: createElement("li", null, "A") }))).toContain('aria-label="People"');
    expect(renderToStaticMarkup(createElement(CanvasNote, { children: "Nothing yet" }))).toContain("rounded-[22px]");
  });
});

describe("/you/security", () => {
  it("is You's Sign-in & passkeys sheet in the new frame; prod keeps the page", () => {
    const page = read("app/(kitchen)/you/security/page.tsx");
    expect(page).toContain('router.replace(youSheetHref("security"))');
    expect(page).toContain("return <SecurityScreen />");
    expect(read("components/kitchen/canvas-you-ui.tsx")).toContain("<SecurityBody />");
  });
});

describe("/people/<id>", () => {
  const src = read("components/kitchen/profile-ui.tsx");
  it("is the canvas kit, keeps the balance, Why, the three numbers and Recipes | Cooks", () => {
    for (const t of ["<CanvasPushedHeader", "<CanvasSegmented", "<CanvasRowsList", "Settle up", "Why", '"Saved by"', "<PersonRecipesView", "<PersonRecipeSave"]) expect(src).toContain(t);
    expect(src).not.toContain("money-group-ui");
    expect(src).not.toMatch(/\bK_(CARD|ROWS|SECTION|BUTTON)/);
  });
  it("Settle up opens Money's person page, where Record a payment and Remind are", () => {
    expect(src).toContain("`/money/people/${encodeURIComponent(view.subjectId)}`");
  });
});

describe("/u/<handle> and /community/search", () => {
  const profile = read("components/kitchen/community-profile-ui.tsx");
  it("the profile keeps Follow, Share, mute, block and report, on the kit", () => {
    for (const t of ["<CanvasPushedHeader", "<CanvasSheet", "<CanvasSegmented", "words.mute", "words.block", "Report {atHandle(profile.handle)}", "<ReportSheet", "onShare", "useRemoveFollower"]) expect(profile).toContain(t);
    expect(profile).not.toContain("@/components/ui/sheet");
  });
  it("search is Explore's search with caps labels over rows cards", () => {
    const ui = read("components/kitchen/community-ui.tsx");
    const search = ui.slice(ui.indexOf("export function PeopleSearchScreen"), ui.indexOf("// ── Blocked people"));
    expect(search).toContain('data-people-search="canvas"');
    expect(search).toContain("h-[54px]");
    expect(search).not.toContain("<SectionLabel");
  });
  it("people rows are the canvas's: 15/800 over 12/600, the 38px row button", () => {
    const views = read("components/kitchen/community-views.tsx");
    expect(views).toContain("text-[15px] font-extrabold");
    expect(views).toContain("min-h-[38px]");
  });
});

describe("/connect", () => {
  it("keeps the four switches, the note, Cancel and Allow, as You's switch rows and the board's buttons", () => {
    const src = read("components/kitchen/connect-ui.tsx");
    for (const t of ["SCOPE_ROWS.map", "<CanvasSwitchRow", "NEVER_MOVES_MONEY", "DISCONNECT_HINT", "allowFlow", "cancelFlow", '<CanvasButton kind="quiet"']) expect(src).toContain(t);
    expect(src).not.toContain("K_CARD");
  });
});

describe("/money/group and /money/add-group", () => {
  it("the old board sheet kit is gone; Add group is the kitchen's tall sheet", () => {
    expect(existsSync(`${root}/components/kitchen/money-sheet-kit.tsx`)).toBe(false);
    const add = read("components/kitchen/money-add-group-ui.tsx");
    expect(add).toContain('<CanvasPanel open={open} onClose={close} title={picking ? "Spliteco groups" : "Add group"}');
    expect(add).toContain("<CanvasRadioRows");
    expect(add).toContain("<SplitecoGroupPicker");
  });
  it("Start from Spliteco and its picker render on the kit, Added rows not pickable", () => {
    expect(renderToStaticMarkup(createElement(StartFromSplitecoRow, { picked: { name: "Goa trip", people: 2 }, onOpen: () => undefined }))).toContain("Change");
    const html = renderToStaticMarkup(createElement(SplitecoGroupPicker, { groups: [g("org_goa", "Goa trip"), g("org_flat", "Flat", { kind: "kitchen", madeIn: "cookpool" })], recent: [], addedIds: [], onPick: () => undefined, onClose: () => undefined }));
    expect(html).toContain('data-cv="rows-list"');
    expect(html.match(/<button[^>]*data-group="org_flat"[^>]*>/)?.[0]).toMatch(/ disabled=/);
    expect(html).toContain("Back to Add group");
  });
});
