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
  groupMoneyHref,
  groupPageHref,
  groupSheetTitle,
  joinError,
  leaveConfirm,
  linkText,
  memberActions,
  memberRoleWord,
  moneyOpenFrom,
  simplifyLine,
} from "@web-console-next/components/kitchen/canvas-group";
import { CanvasLineBody, CanvasRowsCard } from "@web-console-next/components/canvas/kit";

// cookpool-canvas CV-12: a group's page and its sheets, the Main board's.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${src}/${f}`, "utf8");
const params = (q: string) => new URLSearchParams(q);

// The owner, 2026-11-26: no group page in the new frame. A group is Money's
// group layer; its settings (members, invite, rules with Simplify debts,
// Leave, Delete) are one drawer behind the layer's gear.
describe("a group's settings drawer", () => {
  it("names a group's drawer in Money's address, with the board's titles", () => {
    expect(groupMoneyHref("org_flat")).toBe("/money?group=org_flat");
    expect(groupMoneyHref("org_flat", "invite")).toBe("/money?group=org_flat&drawer=invite");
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
    expect(moneyOpenFrom(params("group=org_flat&settle=1"))).toEqual({ list: "groups", group: { id: "org_flat", settle: true, drawer: null }, sheet: null });
    expect(moneyOpenFrom(params("group=org_flat&drawer=settings")).group).toEqual({ id: "org_flat", settle: false, drawer: "settings" });
    expect(moneyOpenFrom(params("group=org_flat&drawer=nope")).group?.drawer).toBeNull();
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

  it("is the old page's sheets and nothing else", () => {
    const ui = read("components/kitchen/canvas-group-ui.tsx");
    for (const w of ["export function GroupSettingsDrawer(", "Copy link", "Share", "Make a new link", "GROUP NAME", "MEMBERS ·", "RULES", "+ Invite people", "Leave group", "Delete group", "Create group", "Link or code", "Simplify debts"])
      expect(ui).toContain(w);
    for (const gone of ["export function CanvasGroup(", "+ Add to {group.name}", "function PantryRows(", "function MoneyRows(", "function MemberPane(", 'role="tablist"'])
      expect(ui).not.toContain(gone);
    // TM-19's rename (PATCH), TM-15's remove, and the per-group Simplify switch.
    expect(ui).toContain("client.memberships.rename(group.id, next)");
    expect(ui).toContain("client.memberships.removeMember(group.id, id)");
    expect(ui).toContain("client.memberships.deleteGroup(group.id)");
    expect(ui).toContain("client.spliteco.setGroupSettings(group.id, { simplifyDebts: on })");
    expect(existsSync(`${src}/components/kitchen/group-detail-ui.tsx`)).toBe(false);
  });

  it("every old address to a group lands on it in Money", () => {
    const page = read("app/(kitchen)/groups/[orgSlug]/page.tsx");
    expect(page).toContain("newFrame() ? <ToMoney group={group} /> : <GroupView group={group} />");
    expect(page).toContain("router.replace(groupMoneyHref(group.id, drawer))");
    expect(read("app/(kitchen)/money/group/page.tsx")).toContain('router.replace(id ? moneyGroupHref(id) : "/money?list=groups")');
    expect(read("app/(kitchen)/groups/[orgSlug]/settings/page.tsx")).toContain('groupPageHref(slug, "settings")');
  });

  it("Money's group layer has the gear, no Simplify row, and Settle up alone", () => {
    const money = read("components/kitchen/canvas-money-ui.tsx");
    expect(money).toContain('onSettings={() => setDrawer("settings")}');
    expect(money).toContain("<GroupSettingsDrawer group={org} open={drawer}");
    expect(money).toContain("<MoneyManageGroup id={groupSummary.id} onLeft={left} />");
    expect(money).toContain("<DetailButtons onSettle={settleFromDetail} />");
    expect(money).not.toContain('label="Simplify debts"');
    expect(money).not.toContain('second="Open group"');
    expect(money).not.toContain('second="Manage"');
    expect(money).toContain('<NewGroupPanel open={groupSheet === "new"}');
    expect(money).toContain('<JoinGroupPanel open={groupSheet === "join"}');
    expect(read("app/(kitchen)/groups/page.tsx")).toContain("/money?list=groups");
  });
});
