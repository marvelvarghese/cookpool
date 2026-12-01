// KitchenHub (cookpool-on-spliteco SX-5, design §4): one Durable Object per
// kitchen, addressed by the kitchen's `org_…` id, holding the open WebSockets
// of everyone viewing it.
//
// It uses the WebSocket Hibernation API: sockets are accepted with
// `state.acceptWebSocket`, so between events the object is evicted from
// memory and an idle kitchen costs nothing; a keep-alive `ping` is answered
// `pong` by the runtime itself (setWebSocketAutoResponse) without waking it.
//
// Its three routes are kitchen-worker's alone — nothing reaches a stub but
// what kitchen-worker builds (src/live.ts):
//
//   POST /ticket   { subjectId }   a member's one-use ticket (membership was checked by the caller)
//   GET  /connect?ticket=…         the WebSocket upgrade; the ticket is taken, once, before it expires
//   POST /publish  KitchenLiveEvent   sent as is to every open socket → { delivered }
//
// Tickets are kept in the object's storage, not in memory, so one minted just
// before an eviction still connects. Expired ones are swept on the next mint.

import {
  KITCHEN_LIVE_PING,
  KITCHEN_LIVE_PONG,
  KITCHEN_LIVE_TICKET_TTL_SECONDS,
  isKitchenLiveEventType,
  type KitchenLiveEvent,
} from "@saas/contracts/kitchen-live";

const TICKET_PREFIX = "ticket:";
const TICKET_RE = /^[A-Za-z0-9_-]{16,128}$/;

interface StoredTicket {
  subjectId: string;
  expiresAt: number;
}

/** What a socket remembers across hibernation: whose it is. */
export interface HubAttachment {
  subjectId: string;
}

/**
 * The runtime pieces Node has not got (WebSocketPair, a 101 response, the
 * auto-response pair). The Workers runtime's own by default; tests replace them.
 */
export interface HubRuntime {
  pair(): { client: WebSocket; server: WebSocket };
  upgraded(client: WebSocket): Response;
  autoResponse(state: DurableObjectState): void;
}

export const workersRuntime: HubRuntime = {
  pair() {
    const pair = new WebSocketPair();
    return { client: pair[0], server: pair[1] };
  },
  upgraded(client) {
    return new Response(null, { status: 101, webSocket: client });
  },
  autoResponse(state) {
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(KITCHEN_LIVE_PING, KITCHEN_LIVE_PONG));
  },
};

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}

function newTicket(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function isEvent(value: unknown): value is KitchenLiveEvent {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return (
    isKitchenLiveEventType(e.type) &&
    typeof e.kitchenId === "string" &&
    (e.entityId === null || typeof e.entityId === "string") &&
    typeof e.actor === "string" &&
    typeof e.at === "string"
  );
}

export class KitchenHub {
  /** The runtime this class uses; tests set their own before constructing one. */
  static runtime: HubRuntime = workersRuntime;
  private readonly runtime: HubRuntime;

  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {
    this.runtime = KitchenHub.runtime;
    this.runtime.autoResponse(state);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/ticket" && request.method === "POST") return await this.mint(request);
      if (url.pathname === "/connect" && request.method === "GET") return await this.connect(request, url);
      if (url.pathname === "/publish" && request.method === "POST") return await this.publish(request);
      return text(404, "not found");
    } catch {
      return text(500, "hub error");
    }
  }

  private async mint(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => null)) as { subjectId?: unknown; now?: unknown } | null;
    if (!body || typeof body.subjectId !== "string" || !body.subjectId) return text(400, "subjectId required");
    const now = typeof body.now === "number" ? body.now : Date.now();
    // Sweep what was never used.
    const old = await this.state.storage.list<StoredTicket>({ prefix: TICKET_PREFIX });
    const stale = [...old].filter(([, t]) => t.expiresAt <= now).map(([k]) => k);
    if (stale.length > 0) await this.state.storage.delete(stale);

    const ticket = newTicket();
    const expiresAt = now + KITCHEN_LIVE_TICKET_TTL_SECONDS * 1000;
    await this.state.storage.put<StoredTicket>(TICKET_PREFIX + ticket, { subjectId: body.subjectId, expiresAt });
    return Response.json({ ticket, expiresAt: new Date(expiresAt).toISOString() });
  }

  private async connect(request: Request, url: URL): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return text(426, "expected a websocket upgrade");
    const ticket = url.searchParams.get("ticket") ?? "";
    if (!TICKET_RE.test(ticket)) return text(401, "no ticket");
    const key = TICKET_PREFIX + ticket;
    const stored = await this.state.storage.get<StoredTicket>(key);
    // One use, taken before anything else can.
    if (stored) await this.state.storage.delete(key);
    if (!stored || stored.expiresAt <= Date.now()) return text(401, "ticket expired or used");

    const { client, server } = this.runtime.pair();
    this.state.acceptWebSocket(server, [stored.subjectId]);
    server.serializeAttachment({ subjectId: stored.subjectId } satisfies HubAttachment);
    return this.runtime.upgraded(client);
  }

  private async publish(request: Request): Promise<Response> {
    const event = await request.json().catch(() => null);
    if (!isEvent(event)) return text(400, "not an event");
    const frame = JSON.stringify({
      type: event.type,
      kitchenId: event.kitchenId,
      entityId: event.entityId,
      actor: event.actor,
      at: event.at,
    } satisfies KitchenLiveEvent);
    let delivered = 0;
    for (const socket of this.state.getWebSockets()) {
      try {
        socket.send(frame);
        delivered += 1;
      } catch {
        // A socket closing under us: the runtime drops it.
      }
    }
    return Response.json({ delivered });
  }

  // Screens only listen; anything they send but the auto-answered ping is ignored.
  async webSocketMessage(_socket: WebSocket, _message: string | ArrayBuffer): Promise<void> {}

  async webSocketClose(socket: WebSocket, code: number, _reason: string, _wasClean: boolean): Promise<void> {
    try {
      // 1005/1006 are reserved: they cannot be sent back.
      socket.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      // Already closed.
    }
  }

  async webSocketError(socket: WebSocket, _error: unknown): Promise<void> {
    try {
      socket.close(1011, "error");
    } catch {
      // Already closed.
    }
  }
}
