import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LAST_OWNER_CONFIRM,
  WASTE_CHOICES,
  confirmFor,
  deleteConfirm,
  deleteState,
  groupPageHref,
  groupSheetTitle,
  joinError,
  leaveConfirm,
  linkText,
  memberActions,
  memberRoleWord,
} from "@web-console-next/components/kitchen/canvas-group";
import { CanvasLineBody, CanvasRowsCard } from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-12: a group's page and its sheets, the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");

// The group's words and rules. Money's group layer and its settings drawer
// went with the Money pages (SX-2): a group is its own page again, in every frame.
describe("a group's words and rules", () => {
  it("names a group's address, with the board's titles", () => {
    expect(groupPageHref("flat-4b", "settings")).toBe("/groups/flat-4b?sheet=settings");
    expect(groupSheetTitle("invite", "Flat 4B")).toBe("Invite people");
    expect(groupSheetTitle("settings", "Flat 4B")).toBe("Flat 4B");
    expect(linkText("https://cookpool.app/join/FLT4B7Q2")).toBe("cookpool.app/join/FLT4B7Q2");
  });

  it("keeps TM-15's member rules: owners promote and remove, admins remove anyone but an owner", () => {
    expect(memberActions("owner", "member", false).map((a) => a.label)).toEqual(["Make owner", "Make admin", "Remove from group"]);
    expect(memberActions("owner", "admin", false).map((a) => a.label)).toEqual(["Make owner", "Remove from group"]);
    expect(memberActions("owner", "owner", false).map((a) => a.label)).toEqual(["Remove from group"]);
    expect(memberActions("admin", "member", false).map((a) => a.label)).toEqual(["Remove from group"]);
    expect(memberActions("admin", "owner", false)).toEqual([]);
    expect(memberActions("member", "member", false)).toEqual([]);
    expect(memberActions("owner", "member", true)).toEqual([]);
    expect([memberRoleWord("owner"), memberRoleWord("viewer"), memberRoleWord("member")]).toEqual(["Owner", "Can only view", ""]);
  });

  it("confirms in the board's words", () => {
    expect(confirmFor("remove", "Joel", "Flat 4B")).toEqual({ title: "Remove Joel from Flat 4B?", body: "Their balance here stays, so it can still be settled. They can come back with the join link.", yes: "Remove", danger: true });
    expect(confirmFor("owner", "Anu", "Flat 4B").yes).toBe("Make owner");
    expect(leaveConfirm("Flat 4B").body).toBe("To come back you’ll need its join link.");
    expect(deleteConfirm("Flat 4B").yes).toBe("Delete group");
    expect(LAST_OWNER_CONFIRM.yes).toBeNull();
  });

  it("keeps TM-19: Delete group is the owner's, enabled only when everyone is settled", () => {
    expect(deleteState("owner", true)).toEqual({ shown: true, enabled: true, note: null });
    expect(deleteState("owner", false)).toEqual({ shown: true, enabled: false, note: "Everyone settles up first" });
    expect(deleteState("admin", true).shown).toBe(false);
  });

  it("has the board's rules and join words", () => {
    expect(WASTE_CHOICES.map((w) => w.label)).toEqual(["Shared by everyone", "On whoever bought it"]);
    expect(joinError("full").title).toBe("This group is full");
    expect(joinError("not_found").title).toBe("This link doesn’t work");
  });

  it("draws the kit's rows card and line", () => {
    const html = renderToStaticMarkup(React.createElement(CanvasRowsCard, null, React.createElement(CanvasLineBody, { title: "Anu", sub: "owes you", amount: "₹600", tone: "get" })));
    expect(html).toContain('data-cv="rows-card"');
    expect(html).toContain("rounded-[22px]");
    expect(html).toContain("owes you");
    expect(html).toContain("₹600");
  });

  it("keeps only the join screen; a group is its own page in every frame (SX-2)", () => {
    const ui = read("components/kitchen/canvas-group-ui.tsx");
    expect(ui).toContain("export function CanvasJoinScreen(");
    for (const gone of ["export function GroupSettingsDrawer(", "Simplify debts", "/money"]) expect(ui).not.toContain(gone);
    const page = read("app/(kitchen)/groups/[orgSlug]/page.tsx");
    expect(page).toContain("return <GroupView group={group} />;");
    expect(page).not.toContain("ToMoney");
    expect(read("app/(kitchen)/groups/[orgSlug]/settings/page.tsx")).not.toContain("SimplifyCard");
    expect(read("app/(kitchen)/groups/page.tsx")).not.toContain("/money");
  });
});
