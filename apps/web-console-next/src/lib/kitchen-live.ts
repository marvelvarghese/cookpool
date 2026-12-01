// The live kitchen in the app (cookpool-on-spliteco SX-5, design §4): the pure
// half — where a kitchen's socket is, what an event makes a screen re-read,
// and how long to wait before reconnecting. Dependency-free, so it is tested
// on its own; components/kitchen/live-kitchen.tsx drives the sockets.

import type { KitchenLiveEvent, KitchenLiveEventType } from "@saas/contracts/kitchen-live";
import { isKitchenLiveEventType } from "@saas/contracts/kitchen-live";
import { qk } from "./query-keys";

/** At most this many kitchens are kept live at once (most people are in one or two). */
export const LIVE_KITCHENS_MAX = 5;
/** A keep-alive every this many ms; the hub answers without waking (hibernation). */
export const LIVE_PING_MS = 30_000;
/** Events landing this close together are one re-read. */
export const LIVE_COALESCE_MS = 300;

/** The socket's URL: the API's base (`https://…/api` or the workers.dev API) as ws(s), plus the ticket's path. */
export function liveSocketUrl(apiBase: string, path: string): string {
  const base = apiBase.replace(/\/+$/, "").replace(/^http(s?):\/\//i, (_m, s: string) => `ws${s}://`);
  return `${base}${path}`;
}

/** Wait before the `attempt`-th reconnect (0-based): 1 s, 2 s, 4 s … capped at 30 s, with a little jitter. */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30_000, 1000 * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.8 + 0.4 * random()));
}

/** One frame from the hub, or null for anything that is not an event (a `pong`, garbage). */
export function parseLiveFrame(data: unknown): KitchenLiveEvent | null {
  if (typeof data !== "string" || !data.startsWith("{")) return null;
  try {
    const e = JSON.parse(data) as Record<string, unknown>;
    if (!isKitchenLiveEventType(e.type) || typeof e.kitchenId !== "string" || typeof e.actor !== "string" || typeof e.at !== "string") {
      return null;
    }
    return {
      type: e.type,
      kitchenId: e.kitchenId,
      entityId: typeof e.entityId === "string" ? e.entityId : null,
      actor: e.actor,
      at: e.at,
    };
  } catch {
    return null;
  }
}

type Key = readonly unknown[];

const DISHES: readonly Key[] = [qk.kitchenDishes(), qk.kitchenInbox()];
const STOCK: readonly Key[] = [qk.kitchenPantry(), qk.kitchenInbox()];
const GROCERIES: readonly Key[] = [qk.kitchenStaples(), qk.kitchenPantry()];

const BY_TYPE: Record<KitchenLiveEventType, readonly Key[]> = {
  claim: DISHES,
  "dish.added": [...DISHES, qk.kitchenPantry()],
  "dish.served": DISHES,
  "cook.closed": [...DISHES, qk.kitchenPantry()],
  // Nothing on screen holds a cook in progress yet: the push says it.
  "cook.started": [],
  use: STOCK,
  "stock.changed": STOCK,
  "grocery.changed": GROCERIES,
};

/** The reads an event makes stale (prefixes: one invalidation each). */
export function staleReads(event: KitchenLiveEvent): readonly Key[] {
  return BY_TYPE[event.type];
}

/** Everything a kitchen's screens read: re-read on every (re)connect, since there is no replay. */
export function everyKitchenRead(): readonly Key[] {
  return [qk.kitchenDishes(), qk.kitchenPantry(), qk.kitchenStaples(), qk.kitchenInbox()];
}

/** Should this screen act on `event`? Not on its own writes: it already patched itself. */
export function isOthers(event: KitchenLiveEvent, me: string | null | undefined): boolean {
  return !me || event.actor !== me;
}
