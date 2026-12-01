// A run's way to SplitEco (cookpool-on-spliteco SX-6): what its card says.
// Pure, so it is tested without a screen.

import type { KitchenRun } from "@saas/contracts/kitchen";

export interface RunCardText {
  title: string;
  detail: string | null;
  /** Undo is offered (the window is open). */
  undo: boolean;
  /** Open in SplitEco. */
  href: string | null;
  tone: "quiet" | "pending" | "done" | "warn";
}

/** "9:41" left of the undo window at `now`; "0:00" once it is over. */
export function countdown(closesAt: string, now: number): string {
  const left = Math.max(0, Math.ceil((Date.parse(closesAt) - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** What the card on a run says; null when there is nothing to say (an open run). */
export function runCardText(run: KitchenRun, now: number): RunCardText | null {
  switch (run.status) {
    case "open":
      return null;
    case "pending": {
      const open = run.closesAt !== null && Date.parse(run.closesAt) > now;
      return {
        title: open ? `Goes to SplitEco in ${countdown(run.closesAt!, now)}` : "Sending to SplitEco…",
        detail: open ? "Anyone in the kitchen can undo it until then." : null,
        undo: open,
        href: null,
        tone: "pending",
      };
    }
    case "waiting":
      return {
        title: "Waiting to send",
        detail: "SplitEco couldn't be reached. Cookpool keeps trying — nothing will be sent twice.",
        undo: false,
        href: null,
        tone: "warn",
      };
    case "sent":
      return { title: "Sent to SplitEco", detail: "Balances and settling up are in SplitEco.", undo: false, href: run.splitecoUrl, tone: "done" };
    case "changed":
      return {
        title: "Changed in SplitEco",
        detail: "Someone edited it there, so Cookpool won't change it any more.",
        undo: false,
        href: run.splitecoUrl,
        tone: "warn",
      };
    case "empty":
      return { title: "Nothing to send", detail: "It didn't cost anything.", undo: false, href: null, tone: "quiet" };
    case "deleted":
      return { title: "Removed from SplitEco", detail: null, undo: false, href: null, tone: "quiet" };
    case "canceled":
      return null;
  }
}
