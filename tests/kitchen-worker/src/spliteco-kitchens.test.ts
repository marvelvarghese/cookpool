// Kitchens are SplitEco groups (cookpool-on-spliteco SX-4, design §2), against
// the harness's fake SplitEco: Start a kitchen imports one of your SplitEco
// groups or creates a new one there; a kitchen's members and roles are the
// group's; adding and removing people writes through to SplitEco; and a 401
// from SplitEco ends the person's Cookpool session.

import type {
  GroupMembersResponse,
  ImportableSplitecoGroupsResponse,
  MyKitchensResponse,
  StartKitchenResponse,
} from "@saas/contracts/kitchen";
import { SPLITECO_ORG, createHarness, envelope, newGroup, subOf, type Group, type Harness } from "./harness.js";

const ANU = "usr_anu";
const RAHUL = "usr_rahul";
const MEERA = "usr_meera";
const OUTSIDER = "usr_outsider";

let h: Harness;

afterEach(() => h?.close());

/** A SplitEco group the kitchen does not know yet: made by `admin` in the fake. */
async function splitecoGroupOf(admin: string, name: string, members: Array<[string, "admin" | "member"]> = []): Promise<string> {
  const created = await h.env.SPLITECO_API!.fetch(`https://spliteco.test/v1/organizations/${SPLITECO_ORG}/splits/groups`, {
    method: "POST",
    headers: { authorization: `Bearer tok_${admin}`, "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const { group } = ((await created.json()) as { data: { group: { id: string } } }).data;
  for (const [who, role] of members) {
    await h.env.SPLITECO_API!.fetch(`https://spliteco.test/v1/organizations/${SPLITECO_ORG}/splits/groups/${group.id}/members`, {
      method: "POST",
      headers: { authorization: `Bearer tok_${admin}`, "content-type": "application/json" },
      body: JSON.stringify({ userId: subOf(who), displayName: who, role }),
    });
  }
  return group.id;
}

const settingsPath = (orgId: string) => `/v1/organizations/${orgId}/kitchen/settings`;
const membersPath = (orgId: string) => `/v1/organizations/${orgId}/kitchen/members`;

describe("Start a kitchen: import a SplitEco group", () => {
  it("lists the person's SplitEco groups that are not kitchens yet, and imports one linked to it", async () => {
    h = createHarness();
    const home = await splitecoGroupOf(ANU, "Home", [[RAHUL, "member"]]);
    const trip = await splitecoGroupOf(ANU, "Goa trip");
    await splitecoGroupOf(MEERA, "Not mine");

    const listed = await envelope<ImportableSplitecoGroupsResponse>(await h.call("GET", "/v1/kitchen/me/spliteco-groups", { as: ANU }));
    expect(listed.data.groups).toEqual([
      { id: trip, name: "Goa trip", memberCount: 1, admin: true },
      { id: home, name: "Home", memberCount: 2, admin: true },
    ]);

    const res = await h.call("POST", "/v1/kitchen/kitchens", { as: RAHUL, body: { splitecoGroupId: home } });
    expect(res.status).toBe(201);
    const { kitchen } = (await envelope<StartKitchenResponse>(res)).data;
    expect(kitchen).toMatchObject({ name: "Home", splitecoGroupId: home });
    expect(kitchen.id).toMatch(/^org_[0-9a-f]{32}$/);
    const row = h.db.prepare("SELECT spliteco_org_id, spliteco_group_id, linked_by FROM kitchen_spliteco_groups").all();
    expect(row).toEqual([{ spliteco_org_id: SPLITECO_ORG, spliteco_group_id: home, linked_by: RAHUL }]);

    // Both members now have it; it is no longer importable; a second import is refused.
    for (const who of [ANU, RAHUL]) {
      const mine = await envelope<MyKitchensResponse>(await h.call("GET", "/v1/kitchen/me/kitchens", { as: who }));
      expect(mine.data.kitchens.map((k) => k.id)).toEqual([kitchen.id]);
    }
    const after = await envelope<ImportableSplitecoGroupsResponse>(await h.call("GET", "/v1/kitchen/me/spliteco-groups", { as: ANU }));
    expect(after.data.groups.map((g) => g.id)).toEqual([trip]);
    const again = await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { splitecoGroupId: home } });
    expect(again.status).toBe(409);
    expect((await envelope(again)).error.details).toMatchObject({ reason: "already_a_kitchen" });
  });

  it("refuses a group the person is not in, and a body that is neither import nor create", async () => {
    h = createHarness();
    const theirs = await splitecoGroupOf(MEERA, "Not mine");
    expect((await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { splitecoGroupId: theirs } })).status).toBe(404);
    expect((await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: {} })).status).toBe(422);
    expect((await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { name: "x", splitecoGroupId: theirs } })).status).toBe(422);
    expect(h.db.prepare("SELECT COUNT(*) AS n FROM kitchen_spliteco_groups").get()).toEqual({ n: 0 });
  });
});

describe("Start a kitchen: create new", () => {
  it("creates a plain SplitEco group (nothing says Cookpool) with the person as its admin, then links it", async () => {
    h = createHarness();
    const res = await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { name: "  Flat 4B  " } });
    expect(res.status).toBe(201);
    const { kitchen } = (await envelope<StartKitchenResponse>(res)).data;
    expect(kitchen.name).toBe("Flat 4B");
    expect(kitchen.slug).toMatch(/^flat-4b-[a-z0-9]{6}$/);

    const create = h.splitecoRequests.find((r) => r.method === "POST" && r.path.endsWith("/splits/groups"))!;
    expect(create).toMatchObject({ as: ANU, body: { name: "Flat 4B" } });
    expect(Object.keys(create.body as object)).toEqual(["name"]);

    // The creator is the kitchen's admin: kitchen.settings.manage is theirs.
    const patched = await h.call("PATCH", settingsPath(kitchen.id), { as: ANU, body: { currency: "INR" } });
    expect(patched.status).toBe(200);
    const members = await envelope<GroupMembersResponse>(await h.call("GET", membersPath(kitchen.id), { as: ANU }));
    expect(members.data.members).toEqual([
      { subjectId: ANU, displayName: null, role: "admin", memberId: subOf(ANU), joinedAt: "2026-11-01T00:00:00.000Z" },
    ]);
  });

  it("refuses an empty or too long name without calling SplitEco", async () => {
    h = createHarness();
    for (const name of ["", "   ", "x".repeat(101), 7]) {
      expect((await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { name } })).status).toBe(422);
    }
    expect(h.splitecoRequests.filter((r) => r.method === "POST")).toEqual([]);
  });
});

describe("members and roles come from SplitEco", () => {
  let flat: Group;
  beforeEach(() => {
    h = createHarness();
    flat = newGroup("Flat 4B");
    h.grant(ANU, flat, "admin");
    h.grant(RAHUL, flat, "builder");
  });

  it("maps SplitEco admin to admin and member to member, and lets both in", async () => {
    const members = await envelope<GroupMembersResponse>(await h.call("GET", membersPath(flat.publicId), { as: RAHUL }));
    expect(members.data.members.map((m) => [m.subjectId, m.role])).toEqual([
      [ANU, "admin"],
      [RAHUL, "builder"],
    ]);
    expect(h.decisions.at(-1)?.request.context?.memberships).toEqual([
      { kind: "role_assignment", role: "builder", scope: { kind: "organization", orgId: flat.id } },
    ]);
  });

  it("gives an admin what a member does not have", async () => {
    expect((await h.call("PATCH", settingsPath(flat.publicId), { as: ANU, body: { currency: "INR" } })).status).toBe(200);
    expect((await h.call("PATCH", settingsPath(flat.publicId), { as: RAHUL, body: { currency: "INR" } })).status).toBe(404);
  });

  it("refuses someone who is not in the SplitEco group with the opaque 404, and follows SplitEco when they leave there", async () => {
    expect((await h.call("GET", settingsPath(flat.publicId), { as: OUTSIDER })).status).toBe(404);
    expect((await h.call("GET", settingsPath(flat.publicId), { as: RAHUL })).status).toBe(200);
    h.revoke(RAHUL, flat); // removed in SplitEco itself
    expect((await h.call("GET", settingsPath(flat.publicId), { as: RAHUL })).status).toBe(404);
  });

  it("reads the group once per request, however many checks it makes", async () => {
    const before = h.rosterCalls;
    expect((await h.call("GET", membersPath(flat.publicId), { as: ANU })).status).toBe(200);
    expect(h.rosterCalls - before).toBe(1);
  });

  it("checks the live ticket the same way", async () => {
    // No hub bound here: a member reaches the hub step (503); an outsider never does (404).
    expect((await h.call("POST", `/v1/organizations/${flat.publicId}/kitchen/live/ticket`, { as: OUTSIDER })).status).toBe(404);
    expect((await h.call("POST", `/v1/organizations/${flat.publicId}/kitchen/live/ticket`, { as: RAHUL })).status).toBe(503);
  });
});

describe("people changes write through to SplitEco", () => {
  let flat: Group;
  beforeEach(() => {
    h = createHarness();
    flat = newGroup("Flat 4B");
    h.grant(ANU, flat, "admin");
    h.grant(RAHUL, flat, "builder");
  });

  it("adds a Cookpool person to the SplitEco group as a member, and they are in the kitchen", async () => {
    h.profile(MEERA, { displayName: "Meera", email: "meera@example.com" });
    const res = await h.call("POST", membersPath(flat.publicId), { as: ANU, body: { subjectId: MEERA } });
    expect(res.status).toBe(200);
    expect((await envelope<GroupMembersResponse>(res)).data.members.map((m) => [m.subjectId, m.role])).toEqual([
      [ANU, "admin"],
      [RAHUL, "builder"],
      [MEERA, "builder"],
    ]);
    expect(h.splitecoGroup(flat)!.members.find((m) => m.userId === subOf(MEERA))).toMatchObject({
      displayName: "Meera",
      email: "meera@example.com",
      role: "member",
    });
    expect((await h.call("GET", settingsPath(flat.publicId), { as: MEERA })).status).toBe(200);
  });

  it("adds anyone by name and email: they join in SplitEco, and the kitchen once they use Cookpool", async () => {
    const res = await h.call("POST", membersPath(flat.publicId), { as: ANU, body: { displayName: "Kiran", email: "kiran@example.com" } });
    expect(res.status).toBe(200);
    expect(h.splitecoGroup(flat)!.members.map((m) => m.displayName)).toContain("Kiran");
    expect((await envelope<GroupMembersResponse>(res)).data.members).toHaveLength(2);
    expect((await h.call("POST", membersPath(flat.publicId), { as: ANU, body: { displayName: "Kiran", email: "nope" } })).status).toBe(422);
  });

  it("is an admin's: a member cannot add or remove anyone else", async () => {
    expect((await h.call("POST", membersPath(flat.publicId), { as: RAHUL, body: { subjectId: MEERA } })).status).toBe(404);
    expect((await h.call("DELETE", `${membersPath(flat.publicId)}/${ANU}`, { as: RAHUL })).status).toBe(404);
    expect(h.splitecoRequests.filter((r) => r.method !== "GET")).toEqual([]);
  });

  it("removes someone from the SplitEco group, and they are out of the kitchen", async () => {
    const res = await h.call("DELETE", `${membersPath(flat.publicId)}/${RAHUL}`, { as: ANU });
    expect(res.status).toBe(200);
    expect((await envelope<GroupMembersResponse>(res)).data.members.map((m) => m.subjectId)).toEqual([ANU]);
    expect(h.splitecoRequests.at(-1)).toMatchObject({ method: "DELETE", path: expect.stringContaining(`/members/${subOf(RAHUL)}`), as: ANU });
    expect((await h.call("GET", settingsPath(flat.publicId), { as: RAHUL })).status).toBe(404);
  });

  it("lets a member leave on their own", async () => {
    expect((await h.call("DELETE", `${membersPath(flat.publicId)}/${RAHUL}`, { as: RAHUL })).status).toBe(200);
    expect(h.splitecoGroup(flat)!.members.map((m) => m.userId)).toEqual([subOf(ANU)]);
  });

  it("passes SplitEco's refusal on: someone with a balance is a 409 with its reason", async () => {
    const OWES = "usr_x_owes";
    h.grant(OWES, flat, "builder");
    const res = await h.call("DELETE", `${membersPath(flat.publicId)}/${OWES}`, { as: ANU });
    expect(res.status).toBe(409);
    expect((await envelope(res)).error).toMatchObject({ code: "conflict", details: { reason: "spliteco_refused" } });
  });
});

describe("a 401 from SplitEco", () => {
  it("tells identity to disconnect the person and answers 401, so their session ends", async () => {
    h = createHarness();
    const flat = newGroup("Flat 4B");
    h.grant(ANU, flat, "admin");
    h.splitecoUnauthorized = true;
    const res = await h.call("GET", settingsPath(flat.publicId), { as: ANU });
    expect(res.status).toBe(401);
    expect(h.disconnected).toEqual([ANU]);
    // Identity refuses their token from now on: still 401, nothing more to tell.
    h.splitecoUnauthorized = false;
    expect((await h.call("GET", "/v1/kitchen/me/kitchens", { as: ANU })).status).toBe(401);
    expect(h.disconnected).toEqual([ANU]);
  });

  it("on Start a kitchen is the same 401, and links nothing", async () => {
    h = createHarness();
    h.splitecoUnauthorized = true;
    expect((await h.call("POST", "/v1/kitchen/kitchens", { as: ANU, body: { name: "Flat 4B" } })).status).toBe(401);
    expect(h.disconnected).toEqual([ANU]);
    expect(h.db.prepare("SELECT COUNT(*) AS n FROM kitchen_spliteco_groups").get()).toEqual({ n: 0 });
  });
});
