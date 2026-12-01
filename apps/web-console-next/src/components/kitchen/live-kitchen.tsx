"use client";

import * as React from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session";
import {
  LIVE_COALESCE_MS,
  LIVE_KITCHENS_MAX,
  LIVE_PING_MS,
  everyKitchenRead,
  isOthers,
  liveSocketUrl,
  parseLiveFrame,
  reconnectDelay,
  staleReads,
} from "@/lib/kitchen-live";
import { useGroups, useProfile } from "./data";

/**
 * The live kitchen (cookpool-on-spliteco SX-5), mounted once by the kitchen
 * layout while signed in: one socket per kitchen the person is in (at most
 * LIVE_KITCHENS_MAX), each opened with a one-use ticket from the API. An
 * event from someone else re-reads what it names (dishes, pantry, the
 * shopping list, Home's inbox) — coalesced, so a burst is one re-read. Every
 * (re)connect re-reads everything: the hub keeps no replay. Nothing is drawn:
 * the design system has no live indicator.
 */
export function KitchenLive() {
  const groups = useGroups();
  const ids = React.useMemo(
    () => (groups.data ?? []).map((g) => g.id).filter((id) => id.startsWith("org_")).slice(0, LIVE_KITCHENS_MAX),
    [groups.data],
  );
  return (
    <>
      {ids.map((id) => (
        <LiveKitchen key={id} kitchenId={id} />
      ))}
    </>
  );
}

function invalidator(qc: QueryClient) {
  const pending = new Map<string, readonly unknown[]>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    for (const queryKey of pending.values()) void qc.invalidateQueries({ queryKey });
    pending.clear();
  };
  return {
    add(keys: readonly (readonly unknown[])[]) {
      for (const k of keys) pending.set(JSON.stringify(k), k);
      if (!timer && pending.size > 0) timer = setTimeout(flush, LIVE_COALESCE_MS);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending.clear();
    },
  };
}

function LiveKitchen({ kitchenId }: { kitchenId: string }) {
  const { client, target } = useSession();
  const me = useProfile().data?.id ?? null;
  const qc = useQueryClient();
  const meRef = React.useRef(me);
  meRef.current = me;

  React.useEffect(() => {
    if (typeof WebSocket === "undefined") return;
    let stopped = false;
    let socket: WebSocket | null = null;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    const stale = invalidator(qc);

    const later = () => {
      if (stopped) return;
      retry = setTimeout(open, reconnectDelay(attempt++));
    };

    async function open(): Promise<void> {
      if (stopped) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return; // reopened when shown
      let path: string;
      try {
        path = (await client.kitchen.liveTicket(kitchenId)).path;
      } catch {
        return later();
      }
      if (stopped) return;
      const ws = new WebSocket(liveSocketUrl(target.url, path));
      socket = ws;
      ws.onopen = () => {
        attempt = 0;
        // No replay: whatever happened while away is read again.
        stale.add(everyKitchenRead());
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), LIVE_PING_MS);
      };
      ws.onmessage = (m) => {
        const event = parseLiveFrame(m.data);
        if (event && isOthers(event, meRef.current)) stale.add(staleReads(event));
      };
      ws.onclose = () => {
        if (ping) clearInterval(ping);
        ping = null;
        if (socket === ws) socket = null;
        later();
      };
    }

    // A tab shown again reconnects at once if its socket went while it was hidden (and re-reads).
    const onVisible = () => {
      if (document.visibilityState === "visible" && !socket && !retry) void open();
      if (document.visibilityState === "visible" && retry) {
        clearTimeout(retry);
        retry = null;
        void open();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    void open();

    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (retry) clearTimeout(retry);
      if (ping) clearInterval(ping);
      stale.cancel();
      socket?.close(1000, "bye");
    };
  }, [client, target.url, kitchenId, qc]);

  return null;
}
