import { readFileSync } from "node:fs";
import { deviceRows, NOTIFY_SCREEN, parseRead, PUSH_OFF_ROW, unreadKeys } from "@web-console-next/components/kitchen/notify-rows";
import { notifyDay } from "@web-console-next/components/kitchen/inbox-needs";

// cookpool-canvas CV-16: Notifications is Inbox.dc.html.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");
const UI = read("components/kitchen/notify-ui.tsx");

describe("Notifications (Inbox.dc.html)", () => {
  it("has the SplitEco header: round Back, title, Mark all read, and Settings gear (TSK-7)", () => {
    expect(NOTIFY_SCREEN.title).toBe("Notifications");
    expect(NOTIFY_SCREEN.markAll).toBe("Mark all read");
    // KS-18: the KS pushed screen's fixed header carries Back, the title, Mark all read and the gear.
    expect(UI).toContain("<KsPushedScreen");
    expect(UI).toContain("title={NOTIFY_SCREEN.title}");
    expect(UI).toContain("onBack={back}");
  });

  it("groups rows under TODAY and EARLIER in flush hairline-divided SplitEco lists", () => {
    expect([NOTIFY_SCREEN.today, NOTIFY_SCREEN.earlier]).toEqual(["TODAY", "EARLIER"]);
    expect(UI).toContain('rowsCard(today, "today")');
    expect(UI).toContain('rowsCard(earlier, "earlier", deviceItems)');
    expect(UI).toContain('divide-y divide-slate-100 overflow-hidden rounded-2xl ks-dark:divide-white/10", KS_SURFACE');
    const row = read("components/kitchen/inbox-row-ui.tsx");
    expect(row).toContain('today: "[&>*]:bg-primary [&>*]:text-primary-foreground"');
    expect(row).toContain('earlier: "[&>*]:bg-background [&>*]:text-foreground"');
  });

  it("is Home's Needs you list, which shows its first rows and links here", () => {
    expect(UI).toContain("useNeedsList({ inbox, meId, names, asks })");
    const needs = read("components/kitchen/inbox-needs-ui.tsx");
    expect(needs).toContain("const list = useNeedsList({ inbox, meId, names, asks });");
    expect(needs).toContain('export const NOTIFICATIONS_HREF = "/you/notifications";');
    expect(needs).toContain("<Link href={NOTIFICATIONS_HREF}");
  });

  it("puts what arrived today under Today, the rest and timeless rows under Earlier", () => {
    const now = new Date(2026, 10, 25, 18, 0);
    expect(notifyDay(new Date(2026, 10, 25, 9, 0).toISOString(), now)).toBe("today");
    expect(notifyDay(new Date(2026, 10, 24, 23, 0).toISOString(), now)).toBe("earlier");
    expect(notifyDay(null, now)).toBe("earlier");
    expect(notifyDay("nonsense", now)).toBe("earlier");
  });

  it("shows installing and turning on push as rows, only when they can be done", () => {
    expect(deviceRows({ install: null, pushOff: false })).toEqual([]);
    expect(deviceRows({ install: "prompt", pushOff: true }).map((r) => [r.title, r.action])).toEqual([
      ["Install Cookpool", "Install"],
      [PUSH_OFF_ROW.title, "Turn on"],
    ]);
    expect(deviceRows({ install: "ios", pushOff: false })[0]?.action).toBe("How");
    expect(UI).toContain('install.way === "prompt" || install.way === "ios"');
  });

  it("marks everything read on this device", () => {
    expect(unreadKeys(["a", "b", "c"], new Set(["b"]))).toEqual(["a", "c"]);
    expect([...parseRead('["a",1,"b"]')]).toEqual(["a", "b"]);
    expect(parseRead("{bad").size).toBe(0);
    expect(UI).toContain("disabled={unread.length === 0}");
  });
});
