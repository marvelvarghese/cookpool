// The live kitchen (cookpool-on-spliteco SX-5, design §4): one KitchenHub
// Durable Object per kitchen holds the open WebSockets of everyone viewing it,
// and every kitchen write publishes one small event to it after it commits.
//
//   POST /v1/organizations/{org}/kitchen/live/ticket   a member: a one-use ticket, good for 30 s
//   GET  /v1/kitchen/{org}/live?ticket=…               the WebSocket (Upgrade: websocket)
//   POST /v1/organizations/{org}/kitchen/cooks         "I started cooking": the cook.started event and its push
//
// A browser cannot put the session on a WebSocket, so the socket carries a
// ticket instead: minted by a REST call that resolves the session and checks
// membership, kept by the kitchen's hub, and taken (once) by the connect.
// Events carry ids only, never amounts or names: a screen re-reads (or
// patches) what the event names. There is no replay log — a screen that
// reconnects re-reads everything.

/** What happened, in the kitchen's words. */
export const KITCHEN_LIVE_EVENT_TYPES = [
  /** A claim, a portion set for someone, or the cook's shares. */
  "claim",
  /** A use of a kitchen item. */
  "use",
  /** A dish was cooked and shared with the kitchen. */
  "dish.added",
  /** Portions served out: a correction of a finalized dish. */
  "dish.served",
  /** Someone started cooking (POST …/kitchen/cooks). */
  "cook.started",
  /** A dish was finalized or cancelled. */
  "cook.closed",
  /** The shopping list or Always have: a line added, changed, bought or cleared. */
  "grocery.changed",
  /** A kitchen item was added, edited, removed, wasted, checked or moved back. */
  "stock.changed",
] as const;

export type KitchenLiveEventType = (typeof KITCHEN_LIVE_EVENT_TYPES)[number];

export function isKitchenLiveEventType(value: unknown): value is KitchenLiveEventType {
  return typeof value === "string" && (KITCHEN_LIVE_EVENT_TYPES as readonly string[]).includes(value);
}

/** One event, as every open screen of the kitchen receives it (a JSON text frame). */
export interface KitchenLiveEvent {
  type: KitchenLiveEventType;
  /** The kitchen (`org_…`). */
  kitchenId: string;
  /** What it is about (`dsh_…`, `itm_…`, a shopping line's id…), or null for a kitchen-wide change. */
  entityId: string | null;
  /** Who did it (`usr_…`). A screen may skip its own events: it already patched itself. */
  actor: string;
  /** ISO-8601, when the write committed. */
  at: string;
}

/** How long a ticket may wait before its connect. */
export const KITCHEN_LIVE_TICKET_TTL_SECONDS = 30;

/** The text a screen sends to keep the socket open; the hub answers `pong` without waking. */
export const KITCHEN_LIVE_PING = "ping";
export const KITCHEN_LIVE_PONG = "pong";

export interface KitchenLiveTicketResponse {
  /** One use, KITCHEN_LIVE_TICKET_TTL_SECONDS. */
  ticket: string;
  /** The socket's path on the API (`/v1/kitchen/org_…/live?ticket=…`). */
  path: string;
  expiresAt: string;
}

export function kitchenLivePath(kitchenId: string, ticket: string): string {
  return `/v1/kitchen/${encodeURIComponent(kitchenId)}/live?ticket=${encodeURIComponent(ticket)}`;
}

/** POST …/kitchen/cooks: what is being cooked. */
export interface CookStartedRequest {
  /** The dish or recipe's name, 1–80 characters. */
  name: string;
}

export const COOK_STARTED_NAME_MAX = 80;

export interface CookStartedResponse {
  event: KitchenLiveEvent;
}
