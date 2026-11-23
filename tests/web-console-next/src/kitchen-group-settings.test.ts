import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-15: a group's settings — rename, remove a member, simplify debts, delete.
const page = readFileSync(`${cwd()}/../../apps/web-console-next/src/app/(kitchen)/groups/[orgSlug]/settings/page.tsx`, "utf8");

describe("group settings (TM-15)", () => {
  it("lets owners and admins rename the group, Rename showing only once it changes", () => {
    expect(page).toContain("{manager ? <NameCard group={group} /> : null}");
    expect(page).toContain("client.memberships.rename(group.id, next)");
    expect(page).toMatch(/\{dirty \? \(\s*<Button[\s\S]*?Rename/);
  });

  it("lets owners remove anyone else and admins anyone but an owner, after a confirm", () => {
    expect(page).toContain('const canRemove = !you && m.memberId !== null && (myRole === "owner" || (myRole === "admin" && role !== "owner"));');
    expect(page).toContain("Remove from group");
    expect(page).toContain("client.memberships.removeMember(group.id, target.memberId!)");
    expect(page).toContain("Their balance here stays, so it can still be settled.");
  });

  it("puts Simplify debts behind a switch for owners and admins", () => {
    expect(page).toContain("{manager ? <SimplifyCard group={group} /> : null}");
    expect(page).toContain("client.spliteco.setGroupSettings(group.id, { simplifyDebts: nextOn })");
    expect(page).toContain('role="switch"');
  });

  it("offers Delete group to owners only, and only once everyone is settled", () => {
    expect(page).toContain('{role === "owner" ? <DeleteCard group={group} settled={!!balances.data && balances.data.balances.every((b) => b.balanceMinor === 0)} /> : null}');
    expect(page).toContain("disabled={!settled}");
    expect(page).toContain("Settle everyone up first.");
    expect(page).toContain("client.memberships.deleteGroup(group.id)");
  });
});
