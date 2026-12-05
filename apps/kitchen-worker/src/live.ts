// The live kitchen, kitchen-worker's side (cookpool-on-spliteco SX-5, design
// §4): the routes that open a socket on a kitchen's hub (src/live-hub.ts),
// the publish every kitchen write makes after it commits, and the live
// notifications (push through notifications-worker, each kind its own toggle).
//
//   POST /v1/organizations/{org}/kitchen/live/ticket   kitchen.pantry.read: a member's one-use ticket
//   GET  /v1/kitchen/{org}/live?ticket=…               the socket; the hub takes the ticket
//   POST /v1/organizations/{org}/kitchen/cooks         kitchen.dish.cook: "I started cooking"
//
// AUTHENTICATION. A browser cannot set Authorization on a WebSocket, so the
// session is checked on the ticket's REST call (api-edge resolves it, this
// worker checks membership with the policy engine), and the socket carries
// the ticket alone. api-edge forwards the upgrade with no session; the hub
// refuses a ticket it did not mint, an expired one or a used one.
//
// PUBLISHING. Every write to a kitchen publishes one `KitchenLiveEvent` after
// it committed — through `ctx.defer`, so it never fails or holds up the
// write. The group routes publish from the router (`publishForRoute`: a 2xx
// on a write method of a route in LIVE_ORG_ROUTES); the caller's own routes
// that touch a kitchen (cooking a shared dish, finalizing or cancelling one,
// a shopping run into a group pantry) publish from their handlers' answers
// (`publishForMeRoute`).

import {
  COOK_STARTED_NAME_MAX,
  KITCHEN_EMAILS,
  kitchenLivePath,
  type CookStartedResponse,
  type KitchenEmail,
  type KitchenEmailData,
  type KitchenLiveEvent,
  type KitchenLiveEventType,
  type KitchenLiveTicketResponse,
} from "@saas/contracts/kitchen";
import type { Uuid } from "@saas/db/ids";
import { requireGroupAction } from "./authz.js";
import type { OrgContext, RequestContext } from "./context.js";
import { SYSTEM_ORG_ID, appLink, mailKey, sendAll, type KitchenMail } from "./emails.js";
import type { Env } from "./env.js";
import { errorResponse, notFound, readJsonObject, successResponse, unavailable, validationError } from "./http.js";
import { orgPublicId, parseOrgPublicId } from "./ids.js";

// ── The hub ───────────────────────────────────────────────

const HUB_ORIGIN = "https://kitchen-hub.internal";

function hubFor(env: Pick<Env, "KITCHEN_HUB">, kitchenId: string): DurableObjectStub | null {
  if (!env.KITCHEN_HUB) return null;
  return env.KITCHEN_HUB.get(env.KITCHEN_HUB.idFromName(kitchenId));
}

/** The socket route: GET /v1/kitchen/{org}/live. Matched before the caller's own routes ("me" is not an org id). */
export const LIVE_SOCKET_RE = /^\/v1\/kitchen\/(org_[A-Za-z0-9]+)\/live$/;

/**
 * GET /v1/kitchen/{org}/live?ticket=…: hand the upgrade to the kitchen's hub,
 * which checks the ticket. No actor: the ticket is the authentication.
 */
export async function handleLiveSocket(request: Request, env: Env, kitchenId: string, requestId: string): Promise<Response> {
  if (request.method !== "GET") return errorResponse("unsupported", "Method not allowed", 405, requestId);
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return errorResponse("unsupported", "Expected a WebSocket upgrade", 426, requestId);
  }
  if (!parseOrgPublicId(kitchenId)) return notFound(requestId);
  const hub = hubFor(env, kitchenId);
  if (!hub) return unavailable(requestId);
  const ticket = new URL(request.url).searchParams.get("ticket") ?? "";
  const target = new URL("/connect", HUB_ORIGIN);
  target.searchParams.set("ticket", ticket);
  // Only the upgrade goes on: nothing the client sent but the ticket reaches the hub.
  return hub.fetch(target.toString(), { method: "GET", headers: { upgrade: "websocket" } });
}

/** POST …/kitchen/live/ticket: a member's one-use ticket for the kitchen's socket. */
export async function handleLiveTicket(ctx: OrgContext): Promise<Response> {
  const denied = await requireGroupAction(ctx, "kitchen.pantry.read");
  if (denied) return denied;
  const kitchenId = orgPublicId(ctx.orgId);
  const hub = hubFor(ctx.env, kitchenId);
  if (!hub) return unavailable(ctx.requestId);
  let minted: { ticket?: unknown; expiresAt?: unknown };
  try {
    const response = await hub.fetch(`${HUB_ORIGIN}/ticket`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectId: ctx.actor.subjectId, now: ctx.now().getTime() }),
    });
    if (!response.ok) return unavailable(ctx.requestId);
    minted = (await response.json()) as typeof minted;
  } catch {
    return unavailable(ctx.requestId);
  }
  if (typeof minted.ticket !== "string" || typeof minted.expiresAt !== "string") return unavailable(ctx.requestId);
  return successResponse<KitchenLiveTicketResponse>(
    { ticket: minted.ticket, path: kitchenLivePath(kitchenId, minted.ticket), expiresAt: minted.expiresAt },
    ctx.requestId,
    201,
  );
}

/** Send one event to everyone viewing the kitchen. Never throws; false when it did not reach the hub. */
export async function publishToHub(env: Pick<Env, "KITCHEN_HUB">, event: KitchenLiveEvent): Promise<boolean> {
  const hub = hubFor(env, event.kitchenId);
  if (!hub) return false;
  try {
    const response = await hub.fetch(`${HUB_ORIGIN}/publish`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
    try {
      await response.body?.cancel();
    } catch {
      // Already consumed.
    }
    if (!response.ok) console.warn(`[kitchen-worker] live publish ${event.type}: ${response.status}`);
    return response.ok;
  } catch {
    console.warn(`[kitchen-worker] live publish ${event.type}: unreachable`);
    return false;
  }
}

/** The event a write in `orgId` makes, by the caller, now. */
export function liveEvent(ctx: RequestContext, orgId: string, type: KitchenLiveEventType, entityId: string | null): KitchenLiveEvent {
  return { type, kitchenId: orgPublicId(orgId), entityId, actor: ctx.actor.subjectId, at: ctx.now().toISOString() };
}

/** Publish after the response (best-effort). */
export function publishKitchenEvent(
  ctx: RequestContext,
  orgId: string,
  type: KitchenLiveEventType,
  entityId: string | null,
): Promise<void> {
  const event = liveEvent(ctx, orgId, type, entityId);
  return ctx.defer(() => publishToHub(ctx.env, event));
}

// ── Which writes publish what ─────────────────────────────

/**
 * The group routes that publish, by router name: a 2xx on any of their write
 * methods publishes this event, about the path's first capture after the org
 * (an item, a dish, a line), or the kitchen itself when there is none. The
 * money-free kitchen: no expense, settlement or balance route publishes.
 */
export const LIVE_ORG_ROUTES: Readonly<Record<string, KitchenLiveEventType>> = Object.freeze({
  // Stock (kitchen items).
  "kitchen.items": "stock.changed",
  "kitchen.item": "stock.changed",
  "kitchen.item.waste": "stock.changed",
  "kitchen.item.check": "stock.changed",
  "kitchen.move.undo": "stock.changed",
  "kitchen.txns.reverse": "stock.changed",
  "kitchen.ask.approve": "stock.changed",
  // Uses.
  "kitchen.item.uses": "use",
  // Claims and shares.
  "kitchen.dish.claim": "claim",
  "kitchen.dish.portion": "claim",
  "kitchen.dish.shares": "claim",
  // Closing and correcting a dish.
  "kitchen.dish.finalize": "cook.closed",
  // Closing a run, and its undo (SX-6).
  "kitchen.run.close": "cook.closed",
  "kitchen.run.undo": "cook.closed",
  "kitchen.dish.correct": "dish.served",
  // Groceries: the shopping list and Always have.
  "kitchen.staples": "grocery.changed",
  "kitchen.staple": "grocery.changed",
  "kitchen.staple.bought": "grocery.changed",
  "kitchen.shopping": "grocery.changed",
  "kitchen.shopping.clear": "grocery.changed",
  "kitchen.shopping.item": "grocery.changed",
});

const WRITE_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** After a group route answered: publish its event when it wrote. */
export function publishForRoute(
  ctx: OrgContext,
  routeName: string,
  method: string,
  params: readonly string[],
  response: Response,
): Promise<void> {
  const type = Object.hasOwn(LIVE_ORG_ROUTES, routeName) ? LIVE_ORG_ROUTES[routeName] : undefined;
  if (!type || !WRITE_METHODS.has(method) || response.status < 200 || response.status >= 300) return Promise.resolve();
  return publishKitchenEvent(ctx, ctx.orgId, type, params[0] ?? null);
}

/** The caller's own routes that write to a kitchen, by router name. */
const LIVE_ME_ROUTES: Readonly<Record<string, { method: string; type: KitchenLiveEventType }>> = Object.freeze({
  "kitchen.me.dishes": { method: "POST", type: "dish.added" },
  "kitchen.me.dish.finalize": { method: "POST", type: "cook.closed" },
  "kitchen.me.dish.cancel": { method: "POST", type: "cook.closed" },
  "kitchen.me.dish.post": { method: "POST", type: "dish.added" },
  "kitchen.me.purchases": { method: "POST", type: "stock.changed" },
  "kitchen.me.purchase": { method: "DELETE", type: "stock.changed" },
});

/** The kitchens (and the entity) a caller's-own write touched, read from its answer's `data`. */
export function kitchensTouched(routeName: string, data: unknown): { orgIds: string[]; entityId: string | null } {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (routeName.startsWith("kitchen.me.dish")) {
    const dish = d.dish && typeof d.dish === "object" ? (d.dish as Record<string, unknown>) : null;
    const orgId = dish && typeof dish.orgId === "string" ? dish.orgId : null;
    const id = dish && typeof dish.id === "string" ? dish.id : null;
    return { orgIds: orgId ? [orgId] : [], entityId: id };
  }
  // A shopping run (and its undo): every group pantry its items landed in.
  const orgIds = new Set<string>();
  const visit = (value: unknown, depth: number): void => {
    if (depth > 4 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      for (const v of value) visit(v, depth + 1);
      return;
    }
    const o = value as Record<string, unknown>;
    if (typeof o.orgId === "string" && o.orgId.startsWith("org_")) orgIds.add(o.orgId);
    for (const v of Object.values(o)) if (v && typeof v === "object") visit(v, depth + 1);
  };
  visit(d, 0);
  const id = typeof d.purchaseId === "string" ? d.purchaseId : null;
  return { orgIds: [...orgIds], entityId: id };
}

/** After a caller's-own route answered: publish to each kitchen it wrote to. */
export async function publishForMeRoute(ctx: RequestContext, routeName: string, method: string, response: Response): Promise<void> {
  const rule = Object.hasOwn(LIVE_ME_ROUTES, routeName) ? LIVE_ME_ROUTES[routeName] : undefined;
  if (!rule || rule.method !== method || response.status < 200 || response.status >= 300) return;
  let data: unknown;
  try {
    data = ((await response.clone().json()) as { data?: unknown }).data;
  } catch {
    return;
  }
  const { orgIds, entityId } = kitchensTouched(routeName, data);
  for (const kitchenId of orgIds) {
    const orgId = parseOrgPublicId(kitchenId);
    if (orgId) await publishKitchenEvent(ctx, orgId, rule.type, entityId);
  }
}

// ── Live notifications ────────────────────────────────────

/**
 * A burst is one push: a live notification's key carries the window it fell
 * in, so ten uses logged for you in a few minutes are one "you used" push
 * (and its tag replaces the one on the phone rather than stacking).
 */
export const LIVE_PUSH_WINDOW_MINUTES = 10;

export function windowOf(at: Date, minutes = LIVE_PUSH_WINDOW_MINUTES): string {
  return String(Math.floor(at.getTime() / (minutes * 60_000)));
}

/** One live notification for some people: never for whoever caused it. */
export interface LiveNote {
  kind: KitchenEmail;
  /** The kitchen it is about (its uuid or `org_…`). */
  orgId: string;
  /** Who it is for (`usr_…`); the actor is always left out. */
  to: readonly string[];
  data: KitchenEmailData;
  /** An app path; made absolute with APP_URL. */
  path: string;
  /** What makes it one push per person: `<kind>:<…these>:<usr>`. */
  keyParts: readonly string[];
}

/**
 * Ask notifications-worker for one push-only notification per person (each
 * kind is a person's own toggle, opt-in like every push kind; its email is
 * never sent and the enqueue is recorded). Never throws.
 */
export async function sendLiveNote(ctx: RequestContext, note: LiveNote): Promise<{ sent: number; failed: number }> {
  const to = [...new Set(note.to)].filter((s) => s !== ctx.actor.subjectId);
  if (to.length === 0) return { sent: 0, failed: 0 };
  const people = await ctx.people.users(to);
  const kitchenId = note.orgId.startsWith("org_") ? note.orgId : orgPublicId(note.orgId);
  const mails: KitchenMail[] = [];
  for (const subjectId of to) {
    const person = people.get(subjectId);
    const key = mailKey(note.kind, ...note.keyParts, subjectId);
    if (!person || !person.email.trim() || !key) continue;
    mails.push({
      orgId: SYSTEM_ORG_ID,
      templateKey: note.kind,
      templateData: { ...note.data, kitchenId, url: appLink(ctx.env, note.path), tag: `${note.kind}:${kitchenId}` },
      to: person,
      idempotencyKey: key,
    });
  }
  if (mails.length === 0) return { sent: 0, failed: 0 };
  return sendAll(ctx.env, ctx, mails);
}

/** Whose name to put in a push: their profile's display name, or "Someone". */
async function actorName(ctx: RequestContext): Promise<string> {
  const people = await ctx.people.users([ctx.actor.subjectId]);
  return people.get(ctx.actor.subjectId)?.displayName?.trim() || "Someone";
}

/** POST …/kitchen/cooks: "I started cooking" — the event, and a push to the rest of the kitchen. */
export async function handleCookStarted(ctx: OrgContext, request: Request): Promise<Response> {
  const body = await readJsonObject(request);
  if (!body) return validationError(ctx.requestId, { body: ["Must be a JSON object"] });
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > COOK_STARTED_NAME_MAX) {
    return validationError(ctx.requestId, { name: [`Must be 1–${COOK_STARTED_NAME_MAX} characters`] });
  }
  const denied = await requireGroupAction(ctx, "kitchen.dish.cook");
  if (denied) return denied;

  const event = liveEvent(ctx, ctx.orgId, "cook.started", null);
  await ctx.defer(() => publishToHub(ctx.env, event));
  await ctx.defer(async () => {
    const roster = await ctx.roster.members(ctx.orgId);
    if (!roster.ok) return;
    await sendLiveNote(ctx, {
      kind: KITCHEN_EMAILS.COOK_STARTED,
      orgId: ctx.orgId,
      to: roster.members.map((m) => m.subjectId),
      data: { actorName: await actorName(ctx), dishName: name },
      path: "/home",
      // One per cook per window: starting again a minute later is not news.
      keyParts: [event.kitchenId, ctx.actor.subjectId, windowOf(ctx.now())],
    });
  });
  return successResponse<CookStartedResponse>({ event }, ctx.requestId, 201);
}

/**
 * "You used X" (to the person a use was logged for, as a confirmation):
 * someone else logged it, so they hear it. Grouped: one push per person per
 * kitchen per LIVE_PUSH_WINDOW_MINUTES.
 */
export async function notifyYouUsed(
  ctx: RequestContext,
  orgId: string,
  forSubjects: readonly string[],
  itemName: string,
): Promise<void> {
  const kitchenId = orgId.startsWith("org_") ? orgId : orgPublicId(orgId);
  await sendLiveNote(ctx, {
    kind: KITCHEN_EMAILS.YOU_USED,
    orgId,
    to: forSubjects,
    data: { actorName: await actorName(ctx), itemName },
    path: "/pantry",
    keyParts: [kitchenId, windowOf(ctx.now())],
  });
}

// ── For SX-6: finalizing ──────────────────────────────────

/** A run about to be finalized, or just sent: what SX-6 hands `notifyRunFinalizing`. */
export interface RunNotice {
  /** The kitchen (uuid or `org_…`). */
  orgId: string;
  /** The run (a dish's `dsh_…`, or a grocery run's id): one notice per run and person. */
  runId: string;
  /** What people call it: the dish, or "Groceries". */
  name: string;
  /** Everyone with a share in it (the actor is left out). */
  people: readonly string[];
  /** An app path to the run. */
  path: string;
}

/**
 * SX-6 calls this when a run's undo window opens (`about_to_finalize`, with
 * the minutes left) and when it was posted to SplitEco (`sent_to_spliteco`).
 * One push per run and person per stage; never to whoever closed it; never
 * an amount — SplitEco tells people what they owe. Never throws.
 */
export async function notifyRunFinalizing(
  ctx: RequestContext,
  stage: "about_to_finalize" | "sent_to_spliteco",
  run: RunNotice,
  minutesLeft = 10,
): Promise<{ sent: number; failed: number }> {
  const kind = stage === "about_to_finalize" ? KITCHEN_EMAILS.ABOUT_TO_FINALIZE : KITCHEN_EMAILS.SENT_TO_SPLITECO;
  const kitchenId = run.orgId.startsWith("org_") ? run.orgId : orgPublicId(run.orgId);
  return sendLiveNote(ctx, {
    kind,
    orgId: run.orgId,
    to: run.people,
    data: { runName: run.name, minutesLeft: stage === "about_to_finalize" ? minutesLeft : null },
    path: run.path,
    keyParts: [kitchenId, run.runId],
  });
}

/** For tests and the sweep: the uuid behind a kitchen's public id. */
export function kitchenUuid(kitchenId: string): Uuid | null {
  return parseOrgPublicId(kitchenId);
}
