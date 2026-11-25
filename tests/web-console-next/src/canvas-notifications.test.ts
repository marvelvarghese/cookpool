import { readFileSync } from "node:fs";
import { deviceRows, NOTIFY_SCREEN, parseRead, PUSH_OFF_ROW, unreadKeys } from "@web-console-next/components/kitchen/notify-rows";
import { notifyDay } from "@web-console-next/components/kitchen/inbox-needs";

// cookpool-canvas CV-16: Notifications is Inbox.dc.html.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");
const UI = read("components/kitchen/notify-ui.tsx");

describe("Notifications (Inbox.dc.html)", () => {
  it("has the board's header: round Back, the title and Mark all read", () => {
    expect(NOTIFY_SCREEN.title).toBe("Notifications");
    expect(NOTIFY_SCREEN.markAll).toBe("Mark all read");
    expect(UI).toContain("<h1 className={CV_SCREEN_TITLE}>{NOTIFY_SCREEN.title}</h1>");
    expect(UI).toContain('aria-label="Back" className="cv-press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card"');
  });

  it("groups rows under TODAY and EARLIER in white cards, Today's buttons brown and Earlier's on the cream", () => {
    expect([NOTIFY_SCREEN.today, NOTIFY_SCREEN.earlier]).toEqual(["TODAY", "EARLIER"]);
    expect(UI).toContain('rowsCard(today, "today")');
    expect(UI).toContain('rowsCard(earlier, "earlier", deviceItems)');
    expect(UI).toContain('className="rounded-[24px] bg-card px-3 py-1"');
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

  it("keeps the push switches, badge and test in the gear's sheet; prod's page is as it was", () => {
    expect(UI).toContain("<CanvasSheet open={settings} onClose={() => setSettings(false)} title={PUSH_TITLE}>");
    expect(UI).toContain("<NotificationsSettings />");
    expect(UI).toContain("<BadgeSwitchRow env={env}");
    const page = read("app/(kitchen)/you/notifications/page.tsx");
    expect(page).toContain("if (newFrame()) return <NotificationsScreen />;");
    expect(page).toContain("<h1 className={K_TITLE}>{NOTIFY_TITLE}</h1>");
  });
});
