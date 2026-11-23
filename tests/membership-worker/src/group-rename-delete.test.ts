// A group's name and its end (cookpool-masala TM-19): PATCH renames for owners and
// admins, DELETE deletes for owners alone, through the handler with an in-memory
// repository and a policy fake that grants by role (as the real policy engine does).

import crypto from "node:crypto";
import { asUuid } from "@saas/db";
import { handleUpdateOrganization, type UpdateOrganizationDeps } from "@membership-worker/handlers/update-organization";
import { orgPublicId } from "@membership-worker/ids";
import type { MembershipResult, Organization, RoleAssignment } from "@saas/db/membership";
import type { AppendEventWithAuditInput } from "@saas/db/events";
import type { Env } from "@membership-worker/env";

if (!(globalThis as Record<string, unknown>).crypto) (globalThis as Record<string, unknown>).crypto = crypto;

const ORG = asUuid("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
const ORG_PUB = orgPublicId(ORG);
const NOW = new Date("2026-11-23T10:00:00.000Z");
const ROLES: Record<string, string> = { usr_owner: "owner", usr_admin: "admin", usr_member: "builder" };

function world() {
  const org: Organization = { id: ORG, name: "Flat 4B", slug: "flat-4b", slugLower: "flat-4b", status: "active", parentOrgId: null, joinCode: null, createdAt: NOW, updatedAt: NOW } as Organization;
  let active = 3;
  const events: AppendEventWithAuditInput[] = [];
  const role = (subjectId: string): RoleAssignment[] =>
    ROLES[subjectId] ? [{ id: `ra_${subjectId}`, orgId: ORG, subjectId, subjectType: "user", role: ROLES[subjectId]!, scopeKind: "organization", scopeId: ORG, createdAt: NOW, revokedAt: null } as unknown as RoleAssignment] : [];
  const ok = <T,>(value: T): MembershipResult<T> => ({ ok: true, value });
  const deps: UpdateOrganizationDeps = {
    now: () => NOW,
    repo: {
      listRoleAssignments: async (_o, s) => ok(active > 0 && org.status === "active" ? role(s) : []),
      getOrganizationById: async () => ok({ ...org }),
      renameOrganization: async (_o, name) => {
        if (org.status !== "active") return { ok: false, error: { kind: "not_found" } } as MembershipResult<Organization>;
        org.name = name;
        return ok({ ...org });
      },
      setOrganizationStatus: async (_o, status) => {
        org.status = status;
        return ok({ ...org });
      },
      removeAllMembers: async () => {
        const n = active;
        active = 0;
        return ok(n);
      },
    },
    events: { appendEventWithAudit: async (input) => (events.push(input), { ok: true, value: {} as never }) },
  };
  return { org, events, deps, members: () => active };
}

/** A policy-worker that grants as the policy engine does (tests/policy-engine pins it): rename for owners and admins, delete for owners. */
const GRANTS: Record<string, string[]> = { owner: ["organization.settings.update", "organization.delete"], admin: ["organization.settings.update"] };
const policy = {
  fetch: async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as { action: string; context: { memberships: Array<{ role: string }> } };
    const allow = body.context.memberships.some((m) => (GRANTS[m.role] ?? []).includes(body.action));
    return Response.json({ data: { allow, reason: allow ? "granted" : "no_matching_role", policyVersion: 1, derivedScope: {} } });
  },
} as unknown as Fetcher;
const env = { ENVIRONMENT: "test", POLICY_WORKER: policy } as unknown as Env;
const actor = (subjectId: string) => ({ subjectId, subjectType: "user" });
const patch = (name: unknown) => new Request(`https://m/v1/organizations/${ORG_PUB}`, { method: "PATCH", body: JSON.stringify({ name }) });
const del = () => new Request(`https://m/v1/organizations/${ORG_PUB}`, { method: "DELETE" });
const json = async (r: Response) => (await r.json()) as { data: { organization: { name: string; deleted?: boolean } }; error: { code: string } };

describe("renaming a group (TM-19)", () => {
  it.each(["usr_owner", "usr_admin"])("lets %s rename it, tidying the spaces, with an event", async (who) => {
    const w = world();
    const res = await handleUpdateOrganization(env, patch("  Flat  4B  Home "), "req", actor(who), ORG_PUB, "rename", w.deps);
    expect(res.status).toBe(200);
    expect((await json(res)).data.organization.name).toBe("Flat 4B Home");
    expect(w.events.map((e) => e.event.type)).toEqual(["organization.renamed"]);
    expect(w.events[0]!.event.payload).toEqual({ from: "Flat 4B", to: "Flat 4B Home" });
  });

  it("refuses a member who isn't an owner or admin (403), and someone outside (the opaque 404)", async () => {
    const w = world();
    expect((await handleUpdateOrganization(env, patch("Nope"), "req", actor("usr_member"), ORG_PUB, "rename", w.deps)).status).toBe(403);
    expect((await handleUpdateOrganization(env, patch("Nope"), "req", actor("usr_stranger"), ORG_PUB, "rename", w.deps)).status).toBe(404);
    expect(w.org.name).toBe("Flat 4B");
  });

  it("refuses an empty or too long name", async () => {
    const w = world();
    for (const name of ["", "   ", "x".repeat(61), 7]) {
      expect((await handleUpdateOrganization(env, patch(name), "req", actor("usr_owner"), ORG_PUB, "rename", w.deps)).status).toBe(400);
    }
  });
});

describe("deleting a group (TM-19)", () => {
  it("is the owners' alone: admins and members are refused", async () => {
    for (const who of ["usr_admin", "usr_member"]) {
      const w = world();
      expect((await handleUpdateOrganization(env, del(), "req", actor(who), ORG_PUB, "delete", w.deps)).status).toBe(403);
      expect(w.org.status).toBe("active");
    }
  });

  it("marks it deleted and ends every membership, with an event; then it is gone", async () => {
    const w = world();
    const res = await handleUpdateOrganization(env, del(), "req", actor("usr_owner"), ORG_PUB, "delete", w.deps);
    expect(res.status).toBe(200);
    expect((await json(res)).data.organization).toMatchObject({ name: "Flat 4B", deleted: true });
    expect(w.org.status).toBe("deleted");
    expect(w.members()).toBe(0);
    expect(w.events[0]!.event).toMatchObject({ type: "organization.deleted", payload: { name: "Flat 4B", membersEnded: 3 } });
    expect((await handleUpdateOrganization(env, patch("Again"), "req", actor("usr_owner"), ORG_PUB, "rename", w.deps)).status).toBe(404);
  });
});
