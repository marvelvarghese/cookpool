import * as React from "react";
import { readFileSync, existsSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LAST_OWNER_CONFIRM,
  WASTE_CHOICES,
  confirmFor,
  deleteConfirm,
  deleteState,
  groupAddRows,
  groupBalanceButton,
  groupPageHref,
  groupSettleLink,
  groupSheetFrom,
  groupSheetTitle,
  joinError,
  leaveConfirm,
  linkText,
  memberActions,
  memberRoleWord,
  membersWord,
  moneyOpenFrom,
  moneyRowWords,
  simplifyLine,
} from "@web-console-next/components/kitchen/canvas-group";
import { CanvasLineBody, CanvasRowsCard } from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-12: a group's page and its sheets, the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const params = (q: string) => new URLSearchParams(q);

describe("the group page (CV-12)", () => {
  it("says the balance as the board's button", () => {
    expect(groupBalanceButton(150000, "INR")).toEqual({ text: "You get back ₹1,500", tone: "get", cta: "Settle up ›" });
    expect(groupBalanceButton(-22000, "INR")).toEqual({ text: "You owe ₹220", tone: "owe", cta: "Settle up ›" });
    expect(groupBalanceButton(0, "INR").text).toBe("All settled");
    expect(groupSettleLink("org_flat")).toBe("/money?group=org_flat&settle=1");
    expect(membersWord(4)).toBe("4 members");
    expect(membersWord(1)).toBe("1 member");
  });

  it("has the Money tab's words and + Add's three rows", () => {
    expect(moneyRowWords(60000, "INR")).toEqual({ sub: "owes you", amount: "₹600", tone: "get" });
    expect(moneyRowWords(-22000, "INR")).toEqual({ sub: "you owe", amount: "₹220", tone: "owe" });
    expect(groupAddRows({ slug: "flat-4b", id: "org_flat" }).map((r) => [r.label, r.href])).toEqual([
      ["Expense", "/groups/flat-4b/expense"],
      ["Pantry item", "/pantry/new?pantry=org_flat"],
      ["Dish I cooked", "/cook"],
    ]);
  });

  it("opens a sheet from the address, with the board's titles", () => {
    expect([groupSheetFrom("settings"), groupSheetFrom("invite"), groupSheetFrom("nope"), groupSheetFrom(null)]).toEqual(["settings", "invite", null, null]);
    expect(groupPageHref("flat-4b", "settings")).toBe("/groups/flat-4b?sheet=settings");
    expect(groupSheetTitle("add", "Flat 4B")).toBe("Add to Flat 4B");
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
    expect(leaveConfirm("Flat 4B", 150000, "INR").body).toBe("To come back you’ll need its join link. Your balance here: you get back ₹1,500.");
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
    expect(simplifyLine(true)).toBe("Fewest payments: we combine who owes whom");
    expect(simplifyLine(false)).toBe("Pay back exactly who you owe");
    expect(joinError("full").title).toBe("This group is full");
    expect(joinError("not_found").title).toBe("This link doesn’t work");
  });

  it("lets Money open a group, its Settle up, Groups and the two sheets", () => {
    expect(moneyOpenFrom(params("group=org_flat&settle=1"))).toEqual({ list: "groups", group: { id: "org_flat", settle: true }, sheet: null });
    expect(moneyOpenFrom(params("list=groups&sheet=join"))).toEqual({ list: "groups", group: null, sheet: "join" });
    expect(moneyOpenFrom(params(""))).toEqual({ list: "people", group: null, sheet: null });
    expect(moneyOpenFrom(params("group=<x>")).group).toBeNull();
  });

  it("draws the kit's rows card and line", () => {
    const html = renderToStaticMarkup(React.createElement(CanvasRowsCard, null, React.createElement(CanvasLineBody, { title: "Anu", sub: "owes you", amount: "₹600", tone: "get" })));
    expect(html).toContain('data-cv="rows-card"');
    expect(html).toContain("rounded-[22px]");
    expect(html).toContain("owes you");
    expect(html).toContain("₹600");
  });

  it("is the board's page with every sheet, in the new frame only", () => {
    const ui = read("components/kitchen/canvas-group-ui.tsx");
    for (const s of ['aria-label="Invite people"', 'aria-label="Group settings"', "+ Add to {group.name}", "Copy link", "Share", "Make a new link", "GROUP NAME", "MEMBERS ·", "RULES", "+ Invite people", "Leave group", "Delete group", "Create group", "Link or code", "Simplify debts", 'variant="canvas"'])
      expect(ui).toContain(s);
    // TM-19's rename (PATCH), TM-15's remove, and the per-group Simplify switch.
    expect(ui).toContain("client.memberships.rename(group.id, next)");
    expect(ui).toContain("client.memberships.removeMember(group.id, id)");
    expect(ui).toContain("client.memberships.deleteGroup(group.id)");
    expect(ui).toContain("client.spliteco.setGroupSettings(group.id, { simplifyDebts: on })");
    expect(read("app/(kitchen)/groups/[orgSlug]/page.tsx")).toContain("newFrame() ? <CanvasGroup group={group} /> : <GroupView group={group} />");
    expect(read("app/(kitchen)/groups/[orgSlug]/settings/page.tsx")).toContain('groupPageHref(slug, "settings")');
    expect(existsSync(`${src}/components/kitchen/group-detail-ui.tsx`)).toBe(false);
  });

  it("links Money's group to the full group page, and Money's Join and + New to the sheets", () => {
    const money = read("components/kitchen/canvas-money-ui.tsx");
    expect(money).toContain('second="Open group" onSecond={() => router.push(groupPageHref(slug))}');
    expect(money).toContain('<NewGroupPanel open={groupSheet === "new"}');
    expect(money).toContain('<JoinGroupPanel open={groupSheet === "join"}');
    expect(read("app/(kitchen)/groups/page.tsx")).toContain("/money?list=groups");
  });
});
