// The timers (timers.write), design §2. The balances tool went with
// Cookpool's money (cookpool-on-spliteco SX-2). A timer is
// the one thing an assistant may set directly: it rings on the person's
// phone through the kitchen's per-minute sweep (GC-3).

import { z } from "zod";
import {
  KITCHEN_TIMER_BODY_MAX,
  KITCHEN_TIMER_LABEL_MAX,
  type KitchenTimer,
  type KitchenTimerResponse,
  type KitchenTimersResponse,
} from "@saas/contracts/kitchen";
import { listNames, minutesUntil, plural } from "../format.js";
import { defineTool, edge } from "./types.js";

/** The longest timer an assistant may set (design §2): ten hours. */
export const TIMER_MAX_MINUTES = 600;
/** The shortest: the sweep runs once a minute, and the server takes nothing under 30 s. */
export const TIMER_MIN_MINUTES = 1;

const TIMER_ID_RE = /^tmr_[A-Za-z0-9]{1,64}$/;

// ── timers ─────────────────────────────────────────────────

function timerRow(t: KitchenTimer, now: number) {
  return { id: t.id, label: t.label, note: t.body, endsAt: t.endsAt, minutesLeft: minutesUntil(t.endsAt, now) };
}

export const timerStart = defineTool({
  name: "timer_start",
  scope: "timers.write",
  title: "Start a timer",
  description: `Sets a kitchen timer that rings on the person's phone when it ends (within a minute). ${TIMER_MIN_MINUTES} to ${TIMER_MAX_MINUTES} minutes.`,
  readOnly: false,
  inputSchema: {
    label: z.string().trim().min(1).max(KITCHEN_TIMER_LABEL_MAX).describe('What it is for, shown on the phone: "Rice"'),
    minutes: z.number().min(TIMER_MIN_MINUTES).max(TIMER_MAX_MINUTES).describe("How long, in minutes"),
    note: z.string().trim().min(1).max(KITCHEN_TIMER_BODY_MAX).optional().describe('A line under it: "Turn off the gas"'),
  },
  async run(args, ctx) {
    const endsAt = new Date(ctx.now + Math.round(args.minutes * 60) * 1000).toISOString();
    const res = await edge<KitchenTimerResponse>(ctx, {
      method: "POST",
      path: "/v1/kitchen/me/timers",
      body: { label: args.label, endsAt, ...(args.note ? { body: args.note } : {}) },
    });
    if (!res.ok) return res;
    const timer = timerRow(res.data.timer, ctx.now);
    return { summary: `Timer "${timer.label}" set: it rings on the phone in ${plural(timer.minutesLeft, "minute")}.`, data: { timer } };
  },
});

export const timerList = defineTool({
  name: "timer_list",
  scope: "timers.write",
  title: "List timers",
  description: "The person's kitchen timers that are still running, soonest first.",
  readOnly: true,
  inputSchema: {},
  async run(_args, ctx) {
    const res = await edge<KitchenTimersResponse>(ctx, { method: "GET", path: "/v1/kitchen/me/timers" });
    if (!res.ok) return res;
    const timers = res.data.timers.map((t) => timerRow(t, ctx.now));
    const summary =
      timers.length === 0
        ? "No timers running."
        : `${plural(timers.length, "timer")} running: ${listNames(timers.map((t) => `${t.label} (${t.minutesLeft} min)`))}.`;
    return { summary, data: { timers } };
  },
});

export const timerCancel = defineTool({
  name: "timer_cancel",
  scope: "timers.write",
  title: "Cancel a timer",
  description: "Cancels one of the person's running kitchen timers, so it doesn't ring.",
  readOnly: false,
  inputSchema: {
    timerId: z.string().regex(TIMER_ID_RE).describe("The timer's id (tmr_…) from timer_start or timer_list"),
  },
  async run(args, ctx) {
    const res = await edge<KitchenTimerResponse>(ctx, {
      method: "DELETE",
      path: `/v1/kitchen/me/timers/${encodeURIComponent(args.timerId)}`,
    });
    if (!res.ok) return res;
    const timer = timerRow(res.data.timer, ctx.now);
    return { summary: `Cancelled "${timer.label}".`, data: { timer: { id: timer.id, label: timer.label } } };
  },
});

export const TIMER_TOOLS = [timerStart, timerList, timerCancel];
