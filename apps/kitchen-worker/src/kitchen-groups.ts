import type { RosterMember } from "@saas/contracts/membership";
import { createSqlExecutor } from "@saas/db/d1";
import {
  createKitchenSplitecoGroupsRepository,
  type KitchenSplitecoGroup,
  type KitchenSplitecoGroupsRepository,
} from "@saas/db/kitchen";
import type { Uuid } from "@saas/db/ids";
import type { Env } from "./env.js";
import { orgPublicId } from "./ids.js";
import { createSpliteco, type Spliteco, type SplitecoErrorKind, type SplitecoGroup, type SplitecoRole } from "./spliteco-client.js";

// Who is in a kitchen, and which kitchens someone is in — read from SplitEco
// (cookpool-on-spliteco SX-4, design §2). A kitchen is a SplitEco group
// (kitchen_spliteco_groups links the two); its members and their roles are
// the group's, read through SplitEco's API once per kitchen per request and
// cached on the request's context. Cookpool keeps no list of people.
//
// SplitEco's two roles become the policy engine's: admin → `admin` (kitchen
// admin), member → `builder` (the role the app has always called "member").
// Owner and viewer are never produced.
//
// Only SplitEco members with a Cookpool account (identity-worker's SplitEco links) are
// in a kitchen's roster: a SplitEco placeholder, or someone who never signed
// in to Cookpool, cannot act in Cookpool.

/** SplitEco's role, as the policy engine's role name. */
export function kitchenRoleOf(role: SplitecoRole): "admin" | "builder" {
  return role === "admin" ? "admin" : "builder";
}

/** Why a read of SplitEco failed: `disconnected` ends the caller's session (401). */
export type DirectoryFailure = "disconnected" | "not_linked" | "not_found" | "unavailable";

function failureOf(kind: SplitecoErrorKind): DirectoryFailure {
  if (kind === "disconnected") return "disconnected";
  if (kind === "not_linked") return "not_linked";
  if (kind === "not_found" || kind === "forbidden") return "not_found";
  return "unavailable";
}

export type RosterResult = { ok: true; members: RosterMember[] } | { ok: false; reason?: DirectoryFailure };

export interface Roster {
  /** The kitchen's members with a Cookpool account, oldest first. */
  members(orgId: Uuid): Promise<RosterResult>;
}

/** One kitchen someone is in. */
export interface MemberGroup {
  /** The stored UUID (kitchen rows are keyed by it). */
  orgId: Uuid;
  /** The `org_…` id the API uses. */
  publicId: string;
  slug: string;
  name: string;
  /** admin | builder (SplitEco's member). */
  role: string;
  /** When the kitchen was linked. */
  createdAt: string;
  /** The SplitEco group behind it. */
  splitecoGroupId: string;
}

export type GroupsResult = { ok: true; groups: MemberGroup[] } | { ok: false; reason?: DirectoryFailure };

export interface Groups {
  /** The kitchens `subjectId` is in, by name. */
  of(subjectId: string): Promise<GroupsResult>;
}

/** The per-request reader both share: SplitEco, the link rows, and the caches. */
export interface KitchenDirectory {
  spliteco: Spliteco;
  /** Run `fn` over the link table; null without a database or when it throws. */
  withRepo<T>(fn: (repo: KitchenSplitecoGroupsRepository) => Promise<T>): Promise<T | null>;
  /** Cookpool `usr_…` → SplitEco sub, for those with a link (identity-worker); null when identity cannot answer. */
  subsOf(userIds: readonly string[]): Promise<Map<string, string> | null>;
  /** SplitEco sub → Cookpool `usr_…`, for those with a Cookpool account; null when identity cannot answer. */
  usersOf(subs: readonly string[]): Promise<Map<string, string> | null>;
  kitchen(orgId: string): Promise<KitchenSplitecoGroup | null>;
  /** A SplitEco group's members as a kitchen roster (Cookpool accounts only). */
  rosterOf(group: SplitecoGroup): Promise<RosterMember[] | null>;
  roster: Roster;
  groups: Groups;
}

export interface DirectoryOptions {
  /**
   * Whose SplitEco view reads a kitchen's members: the caller on a request.
   * Null in background work with no caller (the sweeps): each kitchen is then
   * read as the person who linked it.
   */
  as: string | null;
  spliteco?: Spliteco;
}

export function createKitchenDirectory(env: Env, requestId: string, opts: DirectoryOptions): KitchenDirectory {
  const spliteco = opts.spliteco ?? createSpliteco(env, requestId);
  const kitchens = new Map<string, Promise<KitchenSplitecoGroup | null>>();
  const rosters = new Map<string, Promise<RosterResult>>();
  const groupsOf = new Map<string, Promise<GroupsResult>>();

  async function withRepo<T>(fn: (repo: KitchenSplitecoGroupsRepository) => Promise<T>): Promise<T | null> {
    if (!env.PLATFORM_DB) return null;
    const executor = createSqlExecutor(env.PLATFORM_DB);
    try {
      return await fn(createKitchenSplitecoGroupsRepository(executor));
    } catch {
      return null;
    } finally {
      await executor.dispose();
    }
  }

  // Who is who, from identity-worker (POST /v1/internal/spliteco/people), cached both ways.
  const subByUser = new Map<string, string | null>();
  const userBySub = new Map<string, string | null>();

  async function lookupPeople(query: { userIds?: string[]; subs?: string[] }): Promise<boolean> {
    if (!env.IDENTITY_WORKER) return false;
    let response: Response;
    try {
      response = await env.IDENTITY_WORKER.fetch("http://identity-worker/v1/internal/spliteco/people", {
        method: "POST",
        headers: { "content-type": "application/json", "x-request-id": requestId },
        body: JSON.stringify(query),
      });
    } catch {
      return false;
    }
    if (!response.ok) return false;
    let people: unknown;
    try {
      people = ((await response.json()) as { data?: { people?: unknown } } | null)?.data?.people;
    } catch {
      return false;
    }
    if (!Array.isArray(people)) return false;
    for (const id of query.userIds ?? []) subByUser.set(id, null);
    for (const sub of query.subs ?? []) userBySub.set(sub, null);
    for (const p of people) {
      if (!p || typeof p !== "object") continue;
      const { userId, sub } = p as { userId?: unknown; sub?: unknown };
      if (typeof userId !== "string" || typeof sub !== "string") continue;
      subByUser.set(userId, sub);
      userBySub.set(sub, userId);
    }
    return true;
  }

  async function subsOf(userIds: readonly string[]): Promise<Map<string, string> | null> {
    const missing = [...new Set(userIds)].filter((id) => !subByUser.has(id));
    for (let i = 0; i < missing.length; i += 200) {
      if (!(await lookupPeople({ userIds: missing.slice(i, i + 200) }))) return null;
    }
    const out = new Map<string, string>();
    for (const id of userIds) {
      const sub = subByUser.get(id);
      if (sub) out.set(id, sub);
    }
    return out;
  }

  async function usersOf(subs: readonly string[]): Promise<Map<string, string> | null> {
    const missing = [...new Set(subs)].filter((s) => !userBySub.has(s));
    for (let i = 0; i < missing.length; i += 200) {
      if (!(await lookupPeople({ subs: missing.slice(i, i + 200) }))) return null;
    }
    const out = new Map<string, string>();
    for (const sub of subs) {
      const user = userBySub.get(sub);
      if (user) out.set(sub, user);
    }
    return out;
  }

  function kitchen(orgId: string): Promise<KitchenSplitecoGroup | null> {
    let pending = kitchens.get(orgId);
    if (!pending) {
      pending = withRepo((repo) => repo.byOrgId(orgId));
      kitchens.set(orgId, pending);
    }
    return pending;
  }

  async function rosterOf(group: SplitecoGroup): Promise<RosterMember[] | null> {
    const users = await usersOf(group.members.map((m) => m.userId));
    if (!users) return null;
    const members: RosterMember[] = [];
    for (const m of group.members) {
      const subjectId = users.get(m.userId);
      if (!subjectId) continue;
      members.push({
        subjectId,
        subjectType: "user",
        role: kitchenRoleOf(m.role),
        memberId: m.userId,
        joinedAt: m.joinedAt ?? "",
      });
    }
    return members;
  }

  async function readRoster(orgId: Uuid): Promise<RosterResult> {
    const link = await kitchen(orgId);
    if (!link) return { ok: false, reason: "not_found" };
    const viewer = opts.as ?? link.linkedBy;
    const group = await spliteco.as(viewer).getGroup(link.splitecoGroupId);
    if (!group.ok) return { ok: false, reason: failureOf(group.error.kind) };
    const members = await rosterOf(group.value);
    return members ? { ok: true, members } : { ok: false, reason: "unavailable" };
  }

  const roster: Roster = {
    members(orgId) {
      let pending = rosters.get(orgId);
      if (!pending) {
        pending = readRoster(orgId);
        rosters.set(orgId, pending);
      }
      return pending;
    },
  };

  async function readGroups(subjectId: string): Promise<GroupsResult> {
    const sub = (await subsOf([subjectId]))?.get(subjectId);
    if (!sub) return { ok: false, reason: "not_linked" };
    const listed = await spliteco.as(subjectId).listGroups();
    if (!listed.ok) return { ok: false, reason: failureOf(listed.error.kind) };
    const mine = listed.value.filter((g) => g.members.some((m) => m.userId === sub));
    const links = await withRepo((repo) => repo.byGroupIds(mine.map((g) => g.id)));
    if (!links) return { ok: false, reason: "unavailable" };
    const byGroup = new Map(links.map((l) => [l.splitecoGroupId, l] as const));
    const groups: MemberGroup[] = [];
    for (const g of mine) {
      const link = byGroup.get(g.id);
      if (!link) continue;
      const role = g.members.find((m) => m.userId === sub)!.role;
      groups.push({ orgId: link.orgId as Uuid, publicId: orgPublicId(link.orgId), slug: link.slug, name: g.name, role: kitchenRoleOf(role), createdAt: link.createdAt, splitecoGroupId: g.id });
      if (!kitchens.has(link.orgId)) kitchens.set(link.orgId, Promise.resolve(link));
      // The same read is this kitchen's roster when the roster reads as this person.
      if ((opts.as ?? null) === subjectId && !rosters.has(link.orgId)) {
        rosters.set(
          link.orgId,
          rosterOf(g).then((members): RosterResult => (members ? { ok: true, members } : { ok: false, reason: "unavailable" })),
        );
      }
    }
    groups.sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, groups };
  }

  const groups: Groups = {
    of(subjectId) {
      let pending = groupsOf.get(subjectId);
      if (!pending) {
        pending = readGroups(subjectId);
        groupsOf.set(subjectId, pending);
      }
      return pending;
    },
  };

  return { spliteco, withRepo, subsOf, usersOf, kitchen, rosterOf, roster, groups };
}
