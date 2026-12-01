// The live kitchen in the app (cookpool-on-spliteco SX-5): the socket's URL,
// what an event re-reads, the reconnect backoff, and frames that are not events.

import { qk } from "@/lib/query-keys";
import { everyKitchenRead, isOthers, liveSocketUrl, parseLiveFrame, reconnectDelay, staleReads } from "@/lib/kitchen-live";
import type { KitchenLiveEvent } from "@saas/contracts/kitchen-live";

const event = (over: Partial<KitchenLiveEvent> = {}): KitchenLiveEvent => ({
  type: "claim",
  kitchenId: "org_1",
  entityId: "dsh_1",
  actor: "usr_anu",
  at: "2026-12-02T10:00:00.000Z",
  ...over,
});

describe("the live kitchen", () => {
  it("opens the socket on the API's own base, as ws(s)", () => {
    expect(liveSocketUrl("https://cookpool.store/api", "/v1/kitchen/org_1/live?ticket=t")).toBe("wss://cookpool.store/api/v1/kitchen/org_1/live?ticket=t");
    expect(liveSocketUrl("http://localhost:8787/", "/v1/kitchen/org_1/live?ticket=t")).toBe("ws://localhost:8787/v1/kitchen/org_1/live?ticket=t");
  });

  it("re-reads what an event names; a reconnect re-reads everything", () => {
    expect(staleReads(event())).toEqual([qk.kitchenDishes(), qk.kitchenInbox()]);
    expect(staleReads(event({ type: "use" }))).toEqual([qk.kitchenPantry(), qk.kitchenInbox()]);
    expect(staleReads(event({ type: "grocery.changed" }))).toEqual([qk.kitchenStaples(), qk.kitchenPantry()]);
    expect(staleReads(event({ type: "cook.started" }))).toEqual([]);
    expect(everyKitchenRead()).toEqual([qk.kitchenDishes(), qk.kitchenPantry(), qk.kitchenStaples(), qk.kitchenInbox()]);
  });

  it("skips its own events, and reads only events from the hub", () => {
    expect(isOthers(event(), "usr_anu")).toBe(false);
    expect(isOthers(event(), "usr_dev")).toBe(true);
    expect(parseLiveFrame(JSON.stringify(event()))).toEqual(event());
    for (const frame of ["pong", "{", JSON.stringify(event({ type: "paid" as never })), 3, null]) expect(parseLiveFrame(frame)).toBeNull();
  });

  it("backs off 1 s, 2 s, 4 s … to 30 s", () => {
    const mid = () => 0.5;
    expect([0, 1, 2, 5, 10].map((a) => reconnectDelay(a, mid))).toEqual([1000, 2000, 4000, 30000, 30000]);
  });
});
