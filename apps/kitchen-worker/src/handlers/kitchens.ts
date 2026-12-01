// Kitchens are SplitEco groups (cookpool-on-spliteco SX-4, design §2).
//
//   GET    /v1/kitchen/me/kitchens                     the caller's kitchens
//   GET    /v1/kitchen/me/spliteco-groups              their SplitEco groups that are not kitchens yet
//   POST   /v1/kitchen/kitchens                        Start a kitchen: { name } creates a SplitEco
//                                                      group, { splitecoGroupId } imports one
//   PATCH  /v1/organizations/{org}/kitchen/group       rename (admins): the SplitEco group too
//   POST   /v1/organizations/{org}/kitchen/members     add someone (admins): written to SplitEco
//   DELETE /v1/organizations/{org}/kitchen/members/{usr}  remove someone (admins), or leave (yourself)
//
// SplitEco is the source of truth for people: every change here is a call to
// SplitEco's group member endpoints as the caller, and the answer is the
// group's members after it.

import type {
  GroupMembersResponse,
  ImportableSplitecoGroupsResponse,
  KitchenGroupRole,
  KitchenSummary,
  MyKitchensResponse,
  StartKitchenResponse,
} from "@saas/contracts/kitchen";
import type { RosterMember } from "@saas/contracts/membership";
import type { KitchenSplitecoGroup } from "@saas/db/kitchen";
import { requireGroupAction } from "../authz.js";
import type { OrgContext, RequestContext } from "../context.js";
import { conflict, errorResponse, notFound, readJsonObject, successResponse, unauthenticated, unavailable, validationError } from "../http.js";
import { orgPublicId } from "../ids.js";
import type { DirectoryFailure } from "../kitchen-groups.js";
import type { SplitecoError, SplitecoGroup } from "../spliteco-client.js";

export const KITCHEN_NAME_MAX = 100;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A SplitEco failure as this worker answers it. */
export function splitecoFailure(requestId: string, error: SplitecoError): Response {
  switch (error.kind) {
    case "disconnected":
    case "not_linked":
      return unauthenticated(requestId);
    case "not_found":
    case "forbidden":
      return notFound(requestId);
    case "invalid":
      return validationError(requestId, { spliteco: [error.message] });
    case "conflict":
      return conflict(requestId, error.message, "spliteco_refused");
    default:
      return unavailable(requestId);
  }
}

function directoryFailure(requestId: string, reason: DirectoryFailure | undefined): Response {
  if (reason === "disconnected" || reason === "not_linked") return unauthenticated(requestId);
  return unavailable(requestId);
}

function summary(link: Pick<KitchenSplitecoGroup, "orgId" | "slug" | "createdAt" | "splitecoGroupId">, name: string): KitchenSummary {
  return { id: orgPublicId(link.orgId), name, slug: link.slug, createdAt: link.createdAt, splitecoGroupId: link.splitecoGroupId };
}

/** A slug for a new kitchen: its name, then six random characters (unique enough; a clash retries). */
function kitchenSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "kitchen";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${base}-${Array.from(bytes, (b) => (b % 36).toString(36)).join("")}`;
}

/** GET /v1/kitchen/me/kitchens */
export async function handleMyKitchens(ctx: RequestContext): Promise<Response> {
  const mine = await ctx.timings.measure("spliteco", () => ctx.groups.of(ctx.actor.subjectId));
  if (!mine.ok) return directoryFailure(ctx.requestId, mine.reason);
  return successResponse<MyKitchensResponse>(
    {
      kitchens: mine.groups.map((g) =>
        summary({ orgId: g.orgId, slug: g.slug, createdAt: g.createdAt, splitecoGroupId: g.splitecoGroupId }, g.name),
      ),
    },
    ctx.requestId,
  );
}

/** The caller's SplitEco sub; null when they have no link. */
async function subOf(ctx: RequestContext, subjectId: string): Promise<string | null> {
  return (await ctx.directory.subsOf([subjectId]))?.get(subjectId) ?? null;
}

/** GET /v1/kitchen/me/spliteco-groups */
export async function handleImportableGroups(ctx: RequestContext): Promise<Response> {
  const sub = await subOf(ctx, ctx.actor.subjectId);
  if (!sub) return unauthenticated(ctx.requestId);
  const listed = await ctx.timings.measure("spliteco", () => ctx.directory.spliteco.as(ctx.actor.subjectId).listGroups());
  if (!listed.ok) return splitecoFailure(ctx.requestId, listed.error);
  const mine = listed.value.filter((g) => g.members.some((m) => m.userId === sub));
  const linked = await ctx.directory.withRepo((repo) => repo.byGroupIds(mine.map((g) => g.id)));
  if (!linked) return unavailable(ctx.requestId);
  const taken = new Set(linked.map((l) => l.splitecoGroupId));
  const groups = mine
    .filter((g) => !taken.has(g.id))
    .map((g) => ({
      id: g.id,
      name: g.name,
      memberCount: g.members.length,
      admin: g.members.some((m) => m.userId === sub && m.role === "admin"),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return successResponse<ImportableSplitecoGroupsResponse>({ groups }, ctx.requestId);
}

/** POST /v1/kitchen/kitchens */
export async function handleStartKitchen(ctx: RequestContext, request: Request): Promise<Response> {
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const hasName = body.name !== undefined;
  const hasGroup = body.splitecoGroupId !== undefined;
  if (hasName === hasGroup) {
    return validationError(ctx.requestId, { body: ["Send either name (create new) or splitecoGroupId (import)"] });
  }

  const sub = await subOf(ctx, ctx.actor.subjectId);
  if (!sub) return unauthenticated(ctx.requestId);
  const spliteco = ctx.directory.spliteco.as(ctx.actor.subjectId);

  let group: SplitecoGroup;
  if (hasName) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > KITCHEN_NAME_MAX) {
      return validationError(ctx.requestId, { name: [`Must be 1 to ${KITCHEN_NAME_MAX} characters`] });
    }
    // A plain SplitEco group: nothing in it says Cookpool.
    const created = await ctx.timings.measure("spliteco", () => spliteco.createGroup(name));
    if (!created.ok) return splitecoFailure(ctx.requestId, created.error);
    group = created.value;
  } else {
    const groupId = typeof body.splitecoGroupId === "string" ? body.splitecoGroupId.trim() : "";
    if (!groupId || groupId.length > 100) return validationError(ctx.requestId, { splitecoGroupId: ["Must be a SplitEco group id"] });
    const found = await ctx.timings.measure("spliteco", () => spliteco.getGroup(groupId));
    if (!found.ok) return splitecoFailure(ctx.requestId, found.error);
    // Only a member can make their group a kitchen.
    if (!found.value.members.some((m) => m.userId === sub) || found.value.type === "personal") return notFound(ctx.requestId);
    group = found.value;
  }

  const name = group.name.trim().slice(0, KITCHEN_NAME_MAX) || "Kitchen";
  for (let attempt = 0; attempt < 3; attempt++) {
    const linked = await ctx.directory.withRepo((repo) =>
      repo.link({
        orgId: crypto.randomUUID(),
        slug: kitchenSlug(name),
        name,
        splitecoOrgId: group.orgId,
        splitecoGroupId: group.id,
        linkedBy: ctx.actor.subjectId,
        now: ctx.now(),
      }),
    );
    if (!linked) return unavailable(ctx.requestId);
    if (linked.ok) {
      return successResponse<StartKitchenResponse>({ kitchen: summary(linked.kitchen, name) }, ctx.requestId, 201);
    }
    if (linked.reason === "group_taken") {
      return conflict(ctx.requestId, "That SplitEco group is already a kitchen", "already_a_kitchen");
    }
  }
  return unavailable(ctx.requestId);
}

/** The kitchen's link, or the opaque 404 (requireGroupAction ran first, so it exists). */
async function linkOf(ctx: OrgContext): Promise<KitchenSplitecoGroup | Response> {
  const link = await ctx.directory.kitchen(ctx.orgId);
  return link ?? notFound(ctx.requestId);
}

/** The members after a write, from the group SplitEco answered with. */
async function membersAfter(ctx: OrgContext, group: SplitecoGroup): Promise<Response> {
  const roster = await ctx.directory.rosterOf(group);
  if (!roster) return unavailable(ctx.requestId);
  return membersResponse(ctx, roster);
}

/** GET …/kitchen/members and every people write answer this. */
export async function membersResponse(ctx: RequestContext, roster: readonly RosterMember[]): Promise<Response> {
  const names = await ctx.timings.measure("identity", () => ctx.people.names(roster.map((m) => m.subjectId)));
  return successResponse<GroupMembersResponse>(
    {
      members: roster.map((m) => ({
        subjectId: m.subjectId,
        displayName: names.get(m.subjectId) ?? null,
        role: m.role as KitchenGroupRole,
        memberId: typeof m.memberId === "string" && m.memberId ? m.memberId : null,
        joinedAt: typeof m.joinedAt === "string" && m.joinedAt ? m.joinedAt : null,
      })),
    },
    ctx.requestId,
  );
}

/** PATCH /v1/organizations/{org}/kitchen/group */
export async function handleRenameKitchen(ctx: OrgContext, request: Request): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.settings.manage");
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 1 || name.length > KITCHEN_NAME_MAX) {
    return validationError(ctx.requestId, { name: [`Must be 1 to ${KITCHEN_NAME_MAX} characters`] });
  }
  const link = await linkOf(ctx);
  if (link instanceof Response) return link;
  const renamed = await ctx.timings.measure("spliteco", () =>
    ctx.directory.spliteco.as(ctx.actor.subjectId).renameGroup(link.splitecoGroupId, name),
  );
  if (!renamed.ok) return splitecoFailure(ctx.requestId, renamed.error);
  await ctx.directory.withRepo((repo) => repo.rename(ctx.orgId, name, ctx.now()));
  return successResponse<StartKitchenResponse>({ kitchen: summary(link, renamed.value.name) }, ctx.requestId);
}

/** POST /v1/organizations/{org}/kitchen/members */
export async function handleAddKitchenMember(ctx: OrgContext, request: Request): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.settings.manage");
  if (denied) return denied;
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });

  let member: { userId?: string; displayName: string; email?: string; role: "member" };
  if (typeof body.subjectId === "string") {
    const subjectId = body.subjectId;
    const sub = await subOf(ctx, subjectId);
    if (!sub) {
      return errorResponse("validation_failed", "That person has no SplitEco account yet", 422, ctx.requestId, {
        reason: "not_on_spliteco",
      });
    }
    const names = await ctx.people.users([subjectId]);
    const user = names.get(subjectId) ?? null;
    const displayName = user?.displayName?.trim() || user?.email.split("@")[0] || "Member";
    member = { userId: sub, displayName, ...(user?.email ? { email: user.email } : {}), role: "member" };
  } else {
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const fields: Record<string, string[]> = {};
    if (displayName.length < 1 || displayName.length > 100) fields.displayName = ["Must be 1 to 100 characters"];
    if (!EMAIL_RE.test(email) || email.length > 254) fields.email = ["Must be an email address"];
    if (Object.keys(fields).length > 0) return validationError(ctx.requestId, fields);
    member = { displayName, email, role: "member" };
  }

  const link = await linkOf(ctx);
  if (link instanceof Response) return link;
  const added = await ctx.timings.measure("spliteco", () =>
    ctx.directory.spliteco.as(ctx.actor.subjectId).addMember(link.splitecoGroupId, member),
  );
  if (!added.ok) return splitecoFailure(ctx.requestId, added.error);
  return membersAfter(ctx, added.value);
}

/** DELETE /v1/organizations/{org}/kitchen/members/{usr} */
export async function handleRemoveKitchenMember(ctx: OrgContext, _request: Request, params: readonly string[]): Promise<Response> {
  const target = decodeURIComponent(params[0] ?? "");
  const self = target === ctx.actor.subjectId;
  // Anyone may leave; removing someone else is an admin's.
  const denied = await requireGroupAction(ctx, self ? "kitchen.pantry.read" : "kitchen.settings.manage");
  if (denied) return denied;

  const roster = await ctx.roster.members(ctx.orgId);
  if (!roster.ok) return unavailable(ctx.requestId);
  const member = roster.members.find((m) => m.subjectId === target);
  if (!member?.memberId) return notFound(ctx.requestId);

  const link = await linkOf(ctx);
  if (link instanceof Response) return link;
  const removed = await ctx.timings.measure("spliteco", () =>
    ctx.directory.spliteco.as(ctx.actor.subjectId).removeMember(link.splitecoGroupId, member.memberId),
  );
  if (!removed.ok) return splitecoFailure(ctx.requestId, removed.error);
  return membersAfter(ctx, removed.value);
}
