import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
import { SplitEcoStart, WelcomeHero } from "@web-console-next/components/kitchen/sign-in-screens-ui";

// cookpool-revamp RV-6: You, Community and Sign in in the new look
// (`RvYou`, `RvCommunity`, `RvSignIn`).

const SRC = `${cwd()}/../../apps/web-console-next/src`;

function start(over: Partial<React.ComponentProps<typeof SplitEcoStart>> = {}): string {
  return renderToStaticMarkup(
    React.createElement(SplitEcoStart, {
      title: "Sign in",
      available: true,
      busy: false,
      onContinue: () => undefined,
      notice: null,
      helpHref: "/login/help",
      ...over,
    }),
  );
}

describe("Sign in (RvSignIn, SX-3)", () => {
  it("has one button, Continue with SplitEco, and nothing else to sign in with", () => {
    const out = start();
    expect(out).toContain("Continue with SplitEco");
    expect(out).not.toMatch(/Google|Passkey|Email me a code|>or</);
    expect(out).not.toContain("<input");
    // One helper line: the terms, under Can't sign in?; Terms and Privacy link to its Privacy and terms (RV-18; the board's shorter words, RV-23).
    expect(out.replace(/<[^>]+>/g, "")).toContain("By continuing you agree to the Terms and Privacy.");
    expect(out).toMatch(/href="\/login\/help#privacy"[^>]*>Terms<\/a>/);
    expect(out).toMatch(/href="\/login\/help#privacy"[^>]*>Privacy<\/a>/);
  });

  it("is busy while leaving or while the providers load, and off when SplitEco is not offered", () => {
    expect(start({ busy: true })).toContain("Opening SplitEco");
    expect(start({ available: null })).toContain("aria-busy");
    expect(start({ available: false })).toMatch(/<button[^>]*disabled/);
  });

  it("draws the SplitEco-style welcome header cleanly with no chips", () => {
    const out = renderToStaticMarkup(React.createElement(WelcomeHero, { title: "Good to see you again." }));
    expect(out).toContain("bg-[var(--sw-bg)]");
    expect(out).toContain("text-[var(--sw-fg)]");
    expect(out).toContain("Good to see you again.");
    expect(out).not.toContain("You&#x27;re square");
  });

  it("turns dark on for sign-in only with the new look, after mount", () => {
    const page = readFileSync(`${SRC}/app/login/page.tsx`, "utf8");
    expect(page).toContain("useKitchenBodyTheme(newLook)");
    expect(page).toContain("newLook && KITCHEN_NEW_LOOK_CLASS");
    expect(readFileSync(`${SRC}/components/kitchen/sign-in-screens-ui.tsx`, "utf8")).toMatch(/React\.useEffect\(\(\) => setOn\(newFrame\(\)\), \[\]\)/);
  });
});

describe("the new look's rules in RV-6's screens", () => {
  // cookpool-canvas CV-13: You, its AI sheet and Blocked people are the Main board's (800s), so they left this list.
  // CV-14: the feed, a post and Activity are Community.dc.html (800s), so they left it too.
  // CV-17: profiles, people rows and their parts (community-profile-ui, community-views) are on the canvas kit too.
  const FILES = [
    "components/kitchen/you-settings-ui.tsx",
    "components/kitchen/sign-in-ui.tsx",
    "components/kitchen/sign-in-screens-ui.tsx",
    "components/kitchen/sign-in-help-ui.tsx",
    "components/kitchen/community-post-views.tsx",
    "components/kitchen/community-setup-ui.tsx",
    "components/kitchen/community-share-ui.tsx",
    "components/kitchen/community-report-ui.tsx",
    "app/login/page.tsx",
    "app/login/help/page.tsx",
  ];

  it.each(FILES)("%s uses tokens and SplitEco weights (no raw hex or heavy bold)", (file) => {
    const text = readFileSync(`${SRC}/${file}`, "utf8");
    expect(text).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(text).not.toMatch(/\bfont-(bold|extrabold|black)\b/);
  });
});
