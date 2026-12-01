import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-masala TM-15, then cookpool-on-spliteco SX-4: a kitchen's settings — rename,
// add and remove people, leave — every people change written through to its SplitEco group.
const root = `${cwd()}/../../apps/web-console-next/src`;
const page = readFileSync(`${root}/app/(kitchen)/groups/[orgSlug]/settings/page.tsx`, "utf8");
const start = readFileSync(`${root}/components/kitchen/new-group-dialog.tsx`, "utf8");
const groups = readFileSync(`${root}/app/(kitchen)/groups/page.tsx`, "utf8");
const data = readFileSync(`${root}/components/kitchen/data.ts`, "utf8");

describe("kitchen settings (TM-15, SX-4)", () => {
  it("lets admins rename the kitchen and its SplitEco group, Rename showing only once it changes", () => {
    expect(page).toContain("{manager ? <NameCard group={group} /> : null}");
    expect(page).toContain("client.kitchen.renameKitchen(group.id, { name: next })");
    expect(page).toMatch(/\{dirty \? \(\s*<Button[\s\S]*?Rename/);
  });

  it("lets admins add people by name and email, through SplitEco", () => {
    expect(page).toContain("{manager ? <AddPeopleCard group={group} /> : null}");
    expect(page).toContain("client.kitchen.addKitchenMember(group.id, { displayName: name.trim(), email: email.trim() })");
  });

  it("lets admins remove anyone else, after a confirm, through SplitEco", () => {
    expect(page).toContain('const canRemove = !you && (myRole === "owner" || myRole === "admin");');
    expect(page).toContain("Remove from kitchen");
    expect(page).toContain("client.kitchen.removeKitchenMember(group.id, target.subjectId)");
  });

  it("leaves through SplitEco, showing its reason when it refuses", () => {
    expect(page).toContain("client.kitchen.removeKitchenMember(group.id, myId)");
    expect(page).toContain("SplitEco said: {refused}");
  });

  it("has no join link, role changes or Delete group any more (SX-4), and no Simplify debts (SX-2)", () => {
    for (const gone of ["InviteCard", "getJoinCode", "PromoteDialog", "updateMemberRole", "DeleteCard", "deleteGroup", "SimplifyCard", "simplifyDebts"]) {
      expect(page).not.toContain(gone);
    }
  });
});

describe("Start a kitchen (SX-4)", () => {
  it("imports one of your SplitEco groups, or creates a new one there", () => {
    expect(start).toContain('{ id: "import", label: "Import from SplitEco" }');
    expect(start).toContain('{ id: "create", label: "Create new" }');
    expect(start).toContain("client.kitchen.importableSplitecoGroups()");
    expect(start).toContain('mode === "create" ? { name: name.trim() } : { splitecoGroupId: picked! }');
  });

  it("is the one button on Groups; joining by link is gone", () => {
    expect(groups).toContain("Start a kitchen");
    expect(groups).not.toContain("JoinGroupDialog");
  });

  it("lists your kitchens from kitchen-worker, not your organizations", () => {
    expect(data).toContain("client.kitchen.myKitchens()");
    expect(data).not.toContain("client.organizations.list()");
  });
});
