import * as React from "react";
import { readFileSync, existsSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasGroupCard, CanvasMenuRow, CanvasSwitchRow } from "@web-console-next/components/canvas/kit";
import {
  SIGN_OUT_BODY,
  YOU_SHEETS,
  YOU_SHEET_HEIGHT,
  YOU_SHEET_TITLE,
  blockedValue,
  cookLine,
  signInValue,
  weekBars,
  youSheetFrom,
  youSheetHref,
} from "@web-console-next/components/kitchen/you-canvas";

// cookpool-canvas CV-13: You is the Main board's YOU, with its sheets.
const SRC = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${SRC}/${p}`, "utf8");
const you = read("components/kitchen/canvas-you-ui.tsx");

describe("You (CV-13)", () => {
  it("renders the board's You in the new frame and today's You in prod", () => {
    expect(read("app/(kitchen)/you/page.tsx")).toContain("newFrame() ? <CanvasYou /> : <YouSettings />");
  });

  it("is the board's order: avatar, followers, cooking card, account, notifications, AI and assistants, privacy, sign out", () => {
    const order = ['aria-label="Edit profile"', "followers</Link>", "<CookingCard", 'title="Account"', 'title="Notifications on this phone"', 'title="AI & assistants"', 'title="Privacy"', "{SIGN_OUT}"];
    const at = order.map((s) => you.indexOf(s));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("draws the compact avatar 64px on the accent tint with the pencil, the name 20/800", () => {
    expect(you).toContain("h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--cp-accent-tint))] text-[26px] font-extrabold text-primary");
    expect(you).toContain("text-[20px] font-extrabold");
    expect(you).toContain("Public profile ›");
  });

  it("keeps every You feature reachable", () => {
    for (const part of ["<HandleSetup bare", "<MeCard", "<FollowRequests", "<SecurityBody", "<AppearanceSheet", "<AiSettingsBody", "<AssistantsBody", "<BlockedList", "<IosInstallSheet", 'href="/you/notifications"', "HELP_CENTRE_HREF", "PRIVACY_HREF", "useSignOut"]) {
      expect(you).toContain(part);
    }
  });

  it("asks before signing out, in the board's words", () => {
    expect(YOU_SHEET_TITLE.signout).toBe("Sign out?");
    expect(SIGN_OUT_BODY).toBe("You can sign back in with Google or a passkey.");
  });

  it("titles and sizes the sheets as the board", () => {
    expect(YOU_SHEET_TITLE).toMatchObject({ edit: "Your public profile", cooking: "Your cooking", security: "Sign-in & passkeys", ai: "AI", assistants: "Assistants", blocked: "Blocked people" });
    expect(YOU_SHEET_HEIGHT.edit).toBe("86%");
    expect(YOU_SHEET_HEIGHT.blocked).toBe("42%");
    expect(YOU_SHEET_HEIGHT.ai).toBe("78%");
  });

  it("opens a sheet from the address, and the old pages land on it", () => {
    for (const s of YOU_SHEETS) expect(youSheetFrom(s)).toBe(s);
    expect(youSheetFrom("nope")).toBeNull();
    expect(youSheetHref("ai")).toBe("/you?sheet=ai");
    const pages: Array<[string, string]> = [["ai", "ai"], ["assistants", "assistants"], ["blocked", "blocked"], ["cooks", "cooking"], ["profile", "edit"], ["settings", "edit"]];
    for (const [dir, sheet] of pages) expect(read(`app/(kitchen)/you/${dir}/page.tsx`)).toContain(`<YouSheetRedirect page="/you/${dir}" sheet="${sheet}" />`);
  });

  it("deletes the pre-canvas You pages", () => {
    expect(existsSync(`${SRC}/components/kitchen/you-home-ui.tsx`)).toBe(false);
    expect(existsSync(`${SRC}/components/kitchen/you-cooking-ui.tsx`)).toBe(false);
    expect(read("components/kitchen/profile-ui.tsx")).not.toContain("export function YourCooks");
    expect(read("components/kitchen/ai-settings-ui.tsx")).not.toContain("AiSettingsScreen");
    expect(read("components/kitchen/assistants-ui.tsx")).not.toContain("AssistantsScreen");
  });

  it("reads the rows' values", () => {
    expect(signInValue(false, null)).toBe("Email");
    expect(signInValue(true, 2)).toBe("2 passkeys");
    expect(signInValue(true, 1)).toBe("1 passkey");
    expect(signInValue(null, null)).toBeNull();
    expect(blockedValue(0)).toBe("None");
    expect(blockedValue(1)).toBe("1");
    expect(cookLine({ when: "yesterday", where: "Flat 4B", portions: "4 portions" })).toBe("Yesterday · Flat 4B · 4 portions");
  });

  it("draws the cooking card's bars, this week in the accent", () => {
    const bars = weekBars([0, 2, 4]);
    expect(bars.map((b) => b.pct)).toEqual([8, 50, 100]);
    expect(bars.map((b) => b.now)).toEqual([false, false, true]);
  });
});

describe("the kit's You pieces (CV-13)", () => {
  it("draws a group card: caps label over a white radius-22 card", () => {
    const html = renderToStaticMarkup(<CanvasGroupCard title="Account"><span>x</span></CanvasGroupCard>);
    expect(html).toContain("text-[12px] font-extrabold uppercase");
    expect(html).toContain("rounded-[22px] bg-card px-3.5 py-0.5");
  });

  it("draws a menu row 58px with its 34px tile, label, value and chevron", () => {
    const html = renderToStaticMarkup(<CanvasMenuRow icon={<i />} label="AI" value="3 of 50 used" accent onClick={() => undefined} />);
    expect(html).toContain("h-[58px]");
    expect(html).toContain("h-[34px] w-[34px]");
    expect(html).toContain("3 of 50 used");
  });

  it("draws a switch row whose whole row is the switch, green when on", () => {
    const on = renderToStaticMarkup(<CanvasSwitchRow label="Read receipts" checked onChange={() => undefined} />);
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain("bg-[hsl(var(--cp-owed))]");
    expect(on).toContain("translate-x-[18px]");
  });
});
