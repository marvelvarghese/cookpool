// The claim nudge (cookpool-on-spliteco SX-5, design §4: "someone needs you to
// claim"): once an hour, on the per-minute trigger's top-of-the-hour run.
//
// A dish shared for claims that has been open an hour is nudged once: every
// member who can claim it (not viewers), has no share in it and did not cook
// it hears `kitchen.claim_needed`. Each dish falls in exactly one run's
// window — cooked in [now − 2 h, now − 1 h) — so it is nudged at most once.
// Grouped: one push per person per run, whatever the number of dishes
// ("Egg fried rice is waiting for your claim", or "3 dishes are waiting…").

import { createTimings } from "@saas/contracts/timing";
import { KITCHEN_EMAILS } from "@saas/contracts/kitchen";
import { createSqlExecutor } from "@saas/db/d1";
import { createKitchenRepository } from "@saas/db/kitchen";
import type { Uuid } from "@saas/db/ids";
import type { RequestContext } from "./context.js";
import { CLAIM_ROLES } from "./emails.js";
import type { Env } from "./env.js";
import { createPeople } from "./identity-client.js";
import { generateRequestId, orgPublicId, toPublicId } from "./ids.js";
import { sendLiveNote } from "./live.js";
import { createKitchenDirectory } from "./kitchen-groups.js";

/** Open this long before the nudge… */
export const CLAIM_NUDGE_AFTER_MS = 60 * 60 * 1000;
/** …and nudged in the one hourly run that follows. */
export const CLAIM_NUDGE_WINDOW_MS = 60 * 60 * 1000;
/** The most dishes one run reads. */
export const CLAIM_SWEEP_MAX = 500;

/** Does this minute's run of the per-minute trigger also nudge? The top of each hour. */
export function isClaimSweepMinute(at: Date): boolean {
  return at.getUTCMinutes() === 0;
}

export interface ClaimSweepOutcome {
  dishes: number;
  people: number;
  sent: number;
  failed: number;
}

export function claimSweepLine(o: ClaimSweepOutcome): string {
  return `[scheduled] claim nudge: dishes=${o.dishes} people=${o.people} sent=${o.sent} failed=${o.failed}`;
}

/** Nudge the people an hour-old open dish is still waiting on. Null when the dishes could not be read. */
export async function runClaimSweep(env: Env, options: { now?: () => Date } = {}): Promise<ClaimSweepOutcome | null> {
  if (!env.PLATFORM_DB) return null;
  const clock = options.now ?? (() => new Date());
  const now = clock();
  const requestId = generateRequestId();
  const executor = createSqlExecutor(env.PLATFORM_DB);
  let dishes;
  try {
    const repo = createKitchenRepository(executor);
    const to = new Date(now.getTime() - CLAIM_NUDGE_AFTER_MS);
    const from = new Date(to.getTime() - CLAIM_NUDGE_WINDOW_MS);
    const listed = await repo.listOpenClaimDishesCookedBetween(from, to, CLAIM_SWEEP_MAX);
    if (!listed.ok) return null;
    dishes = listed.value;
  } finally {
    await executor.dispose();
  }

  // No caller: each kitchen is read as the person who linked it (SX-4).
  const directory = createKitchenDirectory(env, requestId, { as: null });
  const ctx: RequestContext = {
    env,
    requestId,
    actor: { subjectType: "system", subjectId: "kitchen-worker" },
    timings: createTimings(),
    now: clock,
    directory,
    roster: directory.roster,
    groups: directory.groups,
    people: createPeople(env.IDENTITY_WORKER, requestId),
    defer: async (work) => {
      try {
        await work();
      } catch {
        // Best-effort.
      }
    },
  };

  // Who each dish waits on.
  const waiting = new Map<string, { orgId: string; dishId: string; name: string }[]>();
  for (const dish of dishes) {
    if (!dish.orgId) continue;
    const roster = await ctx.roster.members(dish.orgId as Uuid);
    if (!roster.ok) continue;
    const claimed = new Set(dish.shares.map((s) => s.subjectId));
    for (const m of roster.members) {
      if (m.subjectId === dish.cook || claimed.has(m.subjectId) || m.role === null || !CLAIM_ROLES.has(m.role)) continue;
      const list = waiting.get(m.subjectId) ?? [];
      list.push({ orgId: dish.orgId, dishId: toPublicId("dsh", dish.id), name: dish.name });
      waiting.set(m.subjectId, list);
    }
  }

  const outcome: ClaimSweepOutcome = { dishes: dishes.length, people: waiting.size, sent: 0, failed: 0 };
  const hour = String(Math.floor(now.getTime() / CLAIM_NUDGE_WINDOW_MS));
  for (const [subjectId, list] of waiting) {
    const first = list[0]!;
    const result = await sendLiveNote(ctx, {
      kind: KITCHEN_EMAILS.CLAIM_NEEDED,
      orgId: first.orgId,
      to: [subjectId],
      data: { dishName: first.name, dishCount: list.length },
      path: list.length === 1 ? `/dishes/${first.dishId}` : "/home",
      keyParts: [orgPublicId(first.orgId), hour],
    });
    outcome.sent += result.sent;
    outcome.failed += result.failed;
  }
  return outcome;
}
