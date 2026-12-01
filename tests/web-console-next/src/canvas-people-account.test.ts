// cookpool-canvas CV-17 (people and account routes): /people/<id>, /u/<handle>,
// /community/search, /connect, /you/security, /money/group and /money/add-group
// render the canvas kit in the new frame, or land on the canvas screen that
// does their job. Every feature stays.

import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasNote, CanvasPushedHeader, CanvasRowsList } from "@web-console-next/components/canvas/kit";

const root = `${cwd()}/../../apps/web-console-next/src`;
const read = (file: string) => readFileSync(`${root}/${file}`, "utf8");

describe("the kit's new pieces", () => {
  it("the pushed header (the pantry routes'): round Back, the title, one action", () => {
    const html = renderToStaticMarkup(createElement(CanvasPushedHeader, { title: "@kabir", onBack: () => undefined, trailing: createElement("span", null, "⋯") }));
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("@kabir");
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
