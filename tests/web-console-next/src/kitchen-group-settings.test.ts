import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-15: a group's settings — rename, remove a member, delete (Simplify debts went with the money, SX-2).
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
    expect(page).not.toContain("Their balance here stays");
  });

  it("has no Simplify debts (SX-2)", () => {
    expect(page).not.toContain("SimplifyCard");
    expect(page).not.toContain("simplifyDebts");
  });

  it("offers Delete group to owners only (no settle-first gate since SX-2)", () => {
    expect(page).toContain('{role === "owner" ? <DeleteCard group={group} /> : null}');
    expect(page).not.toContain("Settle everyone up first.");
    expect(page).toContain("client.memberships.deleteGroup(group.id)");
  });
});
