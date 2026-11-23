import type { Env } from "../env.js";
import type { ActorContext } from "../router.js";
import { createSqlExecutor } from "@saas/db/d1";
import { createMembershipRepository } from "@saas/db/membership";
import { createEventsRepository, type EventsRepository } from "@saas/db/events";
import type { MembershipRepository } from "@saas/db/membership";
import { authorizeViaPolicy } from "../policy-client.js";
import { successResponse, errorResponse } from "../http.js";
import { orgPublicId, parseOrgPublicId } from "../ids.js";

/**
 * A group's name and its end (cookpool-masala TM-19).
 *
 * PATCH /v1/organizations/{org} `{ name }` renames it, for whoever holds
 * organization.settings.update (owners and admins). DELETE /v1/organizations/{org}
 * deletes it, for owners alone (organization.delete): the organization is marked
 * deleted and every membership ends, so it leaves everyone's lists; the ledger's
 * rows stay in the database. Cookpool offers Delete only once everyone is settled.
 * Unknown or not-yours is the opaque 404, as reading it is.
 */

export const ORG_NAME_MAX = 60;

export interface UpdateOrganizationDeps {
  repo: Pick<MembershipRepository, "listRoleAssignments" | "getOrganizationById" | "renameOrganization" | "setOrganizationStatus" | "removeAllMembers">;
  events: Pick<EventsRepository, "appendEventWithAudit">;
  now?: () => Date;
}

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function readName(request: Request): Promise<string | { error: string }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { error: "Must be a JSON object" };
  }
  const name = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).name : undefined;
  if (typeof name !== "string") return { error: "name is required" };
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > ORG_NAME_MAX) return { error: `name must be 1 to ${ORG_NAME_MAX} characters` };
  return trimmed;
}

export async function handleUpdateOrganization(
  env: Env,
  request: Request,
  requestId: string,
  actor: ActorContext,
  orgIdParam: string,
  kind: "rename" | "delete",
  deps?: UpdateOrganizationDeps,
): Promise<Response> {
  const orgUuid = parseOrgPublicId(orgIdParam);
  if (!orgUuid) return errorResponse("not_found", "Organization not found", 404, requestId);
  if (!deps && !env.PLATFORM_DB) return errorResponse("internal_error", "Database not configured", 503, requestId);
  if (!env.POLICY_WORKER) return errorResponse("internal_error", "Service unavailable", 503, requestId);

  const name = kind === "rename" ? await readName(request) : null;
  if (name !== null && typeof name !== "string") {
    return errorResponse("validation_error", "Invalid request", 400, requestId, { fields: { name: [name.error] } });
  }

  const executor = deps ? null : createSqlExecutor(env.PLATFORM_DB!);
  try {
    const repo = deps ? deps.repo : createMembershipRepository(executor!);
    const roles = await repo.listRoleAssignments(orgUuid, actor.subjectId);
    if (!roles.ok) return errorResponse("not_found", "Organization not found", 404, requestId);
    const auth = await authorizeViaPolicy(env.POLICY_WORKER, {
      actor,
      action: kind === "rename" ? "organization.settings.update" : "organization.delete",
      resource: { kind: "organization", id: orgUuid, orgId: orgUuid },
      orgId: orgUuid,
      roleAssignments: roles.value,
      requestId,
    });
    if (!auth.allow) {
      // A member who may not do this sees it; anyone else gets the opaque 404.
      return roles.value.length > 0
        ? errorResponse("forbidden", kind === "rename" ? "Only an owner or admin can rename the group" : "Only an owner can delete the group", 403, requestId)
        : errorResponse("not_found", "Organization not found", 404, requestId);
    }
    const org = await repo.getOrganizationById(orgUuid);
    if (!org.ok || org.value.status !== "active") return errorResponse("not_found", "Organization not found", 404, requestId);

    const now = deps?.now ? deps.now() : new Date();
    type Writes = { txRepo: UpdateOrganizationDeps["repo"]; events: UpdateOrganizationDeps["events"] };
    const run = <T,>(fn: (w: Writes) => Promise<T>): Promise<T> =>
      deps ? fn({ txRepo: deps.repo, events: deps.events }) : executor!.transaction((tx) => fn({ txRepo: createMembershipRepository(tx), events: createEventsRepository(tx) }));
    const result = await run(async ({ txRepo, events }) => {
      let ended = 0;
      let updated = org.value;
      if (kind === "rename") {
        const r = await txRepo.renameOrganization(orgUuid, name as string, now);
        if (!r.ok) return null;
        updated = r.value;
      } else {
        const s = await txRepo.setOrganizationStatus(orgUuid, "deleted", now);
        if (!s.ok) return null;
        const m = await txRepo.removeAllMembers(orgUuid, now);
        if (!m.ok) throw new Error("members_not_removed");
        ended = m.value;
        updated = s.value;
      }
      const e = await events.appendEventWithAudit({
        event: {
          id: randomHex(16),
          type: kind === "rename" ? "organization.renamed" : "organization.deleted",
          version: 1,
          source: "membership-worker",
          occurredAt: now,
          actorType: actor.subjectType,
          actorId: actor.subjectId,
          orgId: orgUuid,
          subjectKind: "organization",
          subjectId: orgUuid,
          requestId,
          payload: kind === "rename" ? { from: org.value.name, to: updated.name } : { name: org.value.name, membersEnded: ended },
        },
        audit: {
          id: randomHex(16),
          category: "membership",
          description: kind === "rename" ? `Group renamed from ${org.value.name} to ${updated.name}` : `Group ${org.value.name} deleted (${ended} members)`,
        },
      });
      if (!e.ok) throw new Error("event_append_failed");
      return updated;
    });
    if (!result) return errorResponse("not_found", "Organization not found", 404, requestId);
    return successResponse(
      { organization: { id: orgPublicId(result.id), name: result.name, slug: result.slug, createdAt: result.createdAt.toISOString(), ...(kind === "delete" ? { deleted: true } : {}) } },
      requestId,
      200,
    );
  } catch {
    return errorResponse("internal_error", "An unexpected error occurred", 500, requestId);
  } finally {
    await executor?.dispose();
  }
}
