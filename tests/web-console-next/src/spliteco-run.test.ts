// A run's card (cookpool-on-spliteco SX-6): what it says for each state.

import type { KitchenRun } from "@saas/contracts/kitchen";
import { countdown, runCardText } from "@web-console-next/components/kitchen/run";

const NOW = Date.parse("2026-12-02T09:00:00.000Z");

const run = (over: Partial<KitchenRun>): KitchenRun => ({
  id: "dsh_1",
  kind: "dish",
  status: "open",
  startedBy: "usr_rahul",
  closesAt: null,
  splitecoExpenseId: null,
  splitecoUrl: null,
  lastError: null,
  nextAttemptAt: null,
  ...over,
});

describe("runCardText", () => {
  it("says nothing while the run is open", () => {
    expect(runCardText(run({}), NOW)).toBeNull();
  });

  it("counts the undo window down, with Undo, until it is over", () => {
    const closesAt = new Date(NOW + 9 * 60_000 + 41_000).toISOString();
    expect(runCardText(run({ status: "pending", closesAt }), NOW)).toMatchObject({ title: "Goes to SplitEco in 9:41", undo: true });
    expect(runCardText(run({ status: "pending", closesAt }), NOW + 10 * 60_000)).toMatchObject({ title: "Sending to SplitEco…", undo: false });
    expect(countdown(closesAt, NOW + 20 * 60_000)).toBe("0:00");
  });

  it("says Waiting to send, Sent to SplitEco with its link, and Changed in SplitEco", () => {
    expect(runCardText(run({ status: "waiting" }), NOW)).toMatchObject({ title: "Waiting to send", tone: "warn" });
    expect(runCardText(run({ status: "sent", splitecoUrl: "https://spliteco.test/x" }), NOW)).toMatchObject({
      title: "Sent to SplitEco",
      href: "https://spliteco.test/x",
    });
    expect(runCardText(run({ status: "changed" }), NOW)).toMatchObject({ title: "Changed in SplitEco", undo: false });
  });
});
