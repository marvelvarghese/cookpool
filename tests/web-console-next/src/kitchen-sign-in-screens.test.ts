import type { JoinPreviewPublic } from "@saas/contracts/membership";
import { DEFAULT_HEADLINE, SPLITECO_BUTTON } from "@web-console-next/components/kitchen/sign-in";
import * as screens from "@web-console-next/components/kitchen/sign-in-screens";
import {
  HELP_PATH,
  helpItems,
  helpPathFor,
  heroTitle,
  privacyMailHref,
  writeToUsHref,
} from "@web-console-next/components/kitchen/sign-in-screens";
import { STATIC_PAGES, redirectRules, staticPageFor } from "@web-console-next/lib/static-pages.mjs";

// cookpool-passkeys PK-3, SX-3: the getting-in screens. Since SX-3 there is
// one way in, Continue with SplitEco, and Can't sign in? is about SplitEco.

const flat4b: JoinPreviewPublic = { groupName: "Flat 4B", inviterFirstName: "Anu", memberCount: 4 };

describe("Sign in (SX-3)", () => {
  it("has the pitch as its headline; a join link names who you are joining", () => {
    expect(heroTitle(null)).toBe(DEFAULT_HEADLINE);
    expect(heroTitle(flat4b)).toBe("Sign in to join Anu and the others");
  });

  it("has no tabs, remembered account or code screen any more", () => {
    const names = Object.keys(screens);
    for (const gone of ["SIGN_IN_TABS", "googleLabel", "rememberedCard", "parseRememberedAccount", "continueMethod", "codeBoxes", "resendButton", "canStartSignUp"]) {
      expect(names).not.toContain(gone);
    }
  });
});

describe("Can't sign in?", () => {
  it("has the SplitEco problems, each with a way forward", () => {
    const items = helpItems({ splitEcoOffered: true, supportEmail: "help@example.com" });
    expect(items.map((i) => i.id)).toEqual(["cancelled", "which", "lost"]);
    expect(items[0]).toMatchObject({ cta: SPLITECO_BUTTON, action: "spliteco", primary: true });
    expect(items[2]).toMatchObject({ cta: "Write to us", action: "write" });
    for (const item of items) {
      expect(item.tips.length).toBeGreaterThan(0);
      expect(item.tips.join(" ")).not.toMatch(/code|Google|passkey/i);
    }
  });

  it("hides Write to us when the console has no support address", () => {
    const items = helpItems({ splitEcoOffered: true, supportEmail: "" });
    expect(items[2]).toMatchObject({ cta: "Back to sign in", action: "sign_in" });
    expect(items[2]!.tips.join(" ")).not.toMatch(/write to us/i);
    expect(privacyMailHref("")).toBeNull();
  });

  it("goes back to sign in when SplitEco is not offered", () => {
    const items = helpItems({ splitEcoOffered: false });
    expect(items[0]).toMatchObject({ cta: "Back to sign in", action: "sign_in" });
    expect(items[1]).toMatchObject({ cta: "Back to sign in", action: "sign_in" });
  });

  it("carries a safe next there and back, and nothing else", () => {
    expect(helpPathFor(null)).toBe(HELP_PATH);
    expect(helpPathFor("/join/KTCH2345")).toBe("/login/help?next=%2Fjoin%2FKTCH2345");
    expect(helpPathFor("//evil.example")).toBe(HELP_PATH);
    expect(helpPathFor("/home")).toBe(HELP_PATH);
  });

  it("writes to the console's contact address with no one's details in it", () => {
    expect(writeToUsHref("help@example.com")).toBe("mailto:help@example.com?subject=Can't%20sign%20in%20to%20Cookpool");
  });

  it("is a static page of its own, served as a file with no rewrite", () => {
    expect(STATIC_PAGES).toContain("/login/help");
    expect(staticPageFor("/login/help")).toBe("/login/help");
    expect(staticPageFor("/login/help/")).toBe("/login/help");
    // cookpool-native NV-6: its own exact rule to its file (html_handling "none"), no dynamic rule.
    expect(redirectRules().filter((r) => r.startsWith("/login/help"))).toEqual(["/login/help /login/help.html 200"]);
  });
});
