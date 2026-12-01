import type { JoinPreviewPublic } from "@saas/contracts/membership";
import {
  DEFAULT_HEADLINE,
  DESKTOP_TITLE,
  INITIAL_SIGN_IN,
  NAME_INVALID_NOTICE,
  NAME_MAX,
  NAME_SAVE_FAILED_NOTICE,
  NETWORK_NOTICE,
  SIGNED_OUT_NOTICE,
  SPLITECO_BUTTON,
  SPLITECO_PROVIDER_ID,
  TERMS_SENTENCE,
  afterOAuthPath,
  canSaveName,
  cleanDisplayName,
  desktopTitle,
  firstRunRedirect,
  joinCard,
  joinCodeFromNext,
  liveInitials,
  looksLikeEmail,
  nameCheck,
  nameExample,
  namePrefill,
  nameStepAction,
  needsName,
  oauthReturnTo,
  offersSplitEco,
  saveNameOutcome,
  signInReducer,
  startHeadline,
  termsHref,
} from "@web-console-next/components/kitchen/sign-in";
import * as signIn from "@web-console-next/components/kitchen/sign-in";

// Cookpool SI-5, SX-3: the sign-in page's model. Since SX-3 the one way in is
// Continue with SplitEco (an OAuth round trip through identity-worker).

describe("SplitEco is the only way in (SX-3)", () => {
  it("offers SplitEco only when the providers list has it", () => {
    expect(SPLITECO_PROVIDER_ID).toBe("spliteco");
    expect(offersSplitEco([])).toBe(false);
    expect(offersSplitEco(null)).toBe(false);
    expect(offersSplitEco(undefined)).toBe(false);
    expect(offersSplitEco([{ id: "google" }, { id: "github" }])).toBe(false);
    expect(offersSplitEco([{ id: "spliteco" }])).toBe(true);
  });

  it("has one button, Continue with SplitEco", () => {
    expect(SPLITECO_BUTTON).toBe("Continue with SplitEco");
  });

  it("keeps none of the email-code, Google or developer sign-in helpers", () => {
    const names = Object.keys(signIn);
    for (const gone of [
      "offersGoogle",
      "sanitizeCode",
      "isCodeComplete",
      "startRefusal",
      "completeOutcome",
      "resendControl",
      "testCodeFor",
      "showsDeveloperSignIn",
      "signInEnvironment",
      "CODE_LENGTH",
    ]) {
      expect(names).not.toContain(gone);
    }
  });

  it("has the signed-out notice and the Terms line", () => {
    expect(SIGNED_OUT_NOTICE).toBe("You were signed out. Sign in to carry on.");
    expect(TERMS_SENTENCE).toBe("By continuing you agree to the Terms and the Privacy notice.");
    expect(termsHref("/login/help?next=%2Fhome")).toBe("/login/help?next=%2Fhome#privacy");
  });

  it("checks the support address loosely", () => {
    expect(looksLikeEmail("anu@example.com")).toBe(true);
    expect(looksLikeEmail("anu")).toBe(false);
    expect(looksLikeEmail("")).toBe(false);
  });
});

describe("next: the join link and SplitEco's returnTo", () => {
  it("finds the join code when next is the join page", () => {
    expect(joinCodeFromNext("/join/KTCH2345")).toBe("KTCH2345");
    expect(joinCodeFromNext("/join/ktch-2345")).toBe("KTCH2345");
    expect(joinCodeFromNext("/join/KTCH2345/")).toBe("KTCH2345");
    expect(joinCodeFromNext("/join/KTCH2345?ref=wa#x")).toBe("KTCH2345");
    expect(joinCodeFromNext("/join/KTCH%2D2345")).toBe("KTCH2345");
  });

  it("refuses anything that is not a same-origin join path", () => {
    expect(joinCodeFromNext(null)).toBeNull();
    expect(joinCodeFromNext("/home")).toBeNull();
    expect(joinCodeFromNext("/groups/join/KTCH2345")).toBeNull();
    expect(joinCodeFromNext("/join/KTCH2345/extra")).toBeNull();
    expect(joinCodeFromNext("/join/NOPE")).toBeNull();
    expect(joinCodeFromNext("/join/%E0%A4%A")).toBeNull();
    expect(joinCodeFromNext("//evil.example/join/KTCH2345")).toBeNull();
    expect(joinCodeFromNext("/\\evil.example/join/KTCH2345")).toBeNull();
    expect(joinCodeFromNext("https://evil.example/join/KTCH2345")).toBeNull();
    expect(joinCodeFromNext("javascript:alert(1)//join/KTCH2345")).toBeNull();
  });

  it("carries only a safe next through SplitEco", () => {
    const origin = "https://cookpool-web-console-next-prod.x.workers.dev";
    expect(oauthReturnTo(origin, "/join/KTCH2345")).toBe(`${origin}/auth/callback?next=%2Fjoin%2FKTCH2345`);
    expect(oauthReturnTo(`${origin}/`, "/pantry?filter=soon")).toBe(`${origin}/auth/callback?next=%2Fpantry%3Ffilter%3Dsoon`);
    expect(oauthReturnTo(origin, null)).toBe(`${origin}/auth/callback`);
    expect(oauthReturnTo(origin, "//evil.example")).toBe(`${origin}/auth/callback`);
    expect(oauthReturnTo(origin, "/\\evil.example")).toBe(`${origin}/auth/callback`);
    expect(oauthReturnTo(origin, "https://evil.example/home")).toBe(`${origin}/auth/callback`);
    expect(oauthReturnTo(origin, "javascript:alert(1)")).toBe(`${origin}/auth/callback`);
  });
});

describe("the join card (SI-4's signed-out preview)", () => {
  const flat: JoinPreviewPublic = { groupName: "Flat 4B", inviterFirstName: "Anu", memberCount: 5 };

  it("names the group, who invited you and how many are in", () => {
    expect(joinCard(flat)).toEqual({
      groupName: "Flat 4B",
      title: "Sign in to join Flat 4B",
      subtitle: "Anu invited you · 5 people are in",
    });
    expect(joinCard({ ...flat, memberCount: 1 }).subtitle).toBe("Anu invited you · 1 person is in");
  });

  it("leaves out what the preview does not know", () => {
    expect(joinCard({ ...flat, inviterFirstName: null }).subtitle).toBe("5 people are in");
    expect(joinCard({ ...flat, inviterFirstName: "  " }).subtitle).toBe("5 people are in");
    expect(joinCard({ ...flat, inviterFirstName: null, memberCount: 0 }).subtitle).toBeNull();
  });

  it("puts who you are joining in the headline", () => {
    expect(startHeadline(null)).toBe(DEFAULT_HEADLINE);
    expect(DEFAULT_HEADLINE).toBe("Cook together. Pay for what you use.");
    expect(startHeadline(flat)).toBe("Sign in to join Anu and the others");
    expect(startHeadline({ ...flat, memberCount: 2 })).toBe("Sign in to join Anu and one other");
    expect(startHeadline({ ...flat, memberCount: 1 })).toBe("Sign in to join Anu");
    expect(startHeadline({ ...flat, inviterFirstName: null })).toBe("Sign in to join Flat 4B");
  });

  it("titles the desktop form 'Sign in', or the join headline", () => {
    expect(desktopTitle(null)).toBe(DESKTOP_TITLE);
    expect(desktopTitle(flat)).toBe("Sign in to join Anu and the others");
  });
});

// ── Cookpool SI-6: the Name step and the first-run checks ─────────────

describe("the Name step's prefill and initials", () => {
  it("prefills from the part of the email before the @, tidied", () => {
    expect(namePrefill("rahul@gmail.com")).toBe("Rahul");
    expect(namePrefill("rahul.varghese@gmail.com")).toBe("Rahul Varghese");
    expect(namePrefill("anu_k+food@example.com")).toBe("Anu K");
    expect(namePrefill("  Meera@Example.com ")).toBe("Meera");
    expect(namePrefill("dev-patel@example.com")).toBe("Dev-patel");
    expect(namePrefill("rv1987@example.com")).toBe("Rv1987");
  });

  it("prefills nothing when there is nothing to go on", () => {
    expect(namePrefill("")).toBe("");
    expect(namePrefill(null)).toBe("");
    expect(namePrefill("@example.com")).toBe("");
    expect(namePrefill("+tag@example.com")).toBe("");
    expect(namePrefill("...@example.com")).toBe("");
  });

  it("never prefills more than a name can hold", () => {
    expect(namePrefill(`${"a".repeat(200)}@example.com`)).toHaveLength(NAME_MAX);
  });

  it("shows initials live, as the groups' avatars will", () => {
    expect(liveInitials("Rahul Varghese")).toBe("RV");
    expect(liveInitials("Rahul")).toBe("R");
    expect(liveInitials("  anu   k  ")).toBe("AK");
    expect(liveInitials("")).toBe("?");
    expect(liveInitials("   ")).toBe("?");
  });

  it("shows the name the way the app will use it", () => {
    expect(nameExample("Rahul Varghese")).toBe('It shows next to what you buy, use and cook, like "Rahul paid ₹60.00".');
    expect(nameExample("  ")).toBe('It shows next to what you buy, use and cook, like "You paid ₹60.00".');
  });

  it("cleans a name the way it is saved", () => {
    expect(cleanDisplayName("  Rahul   Varghese ")).toBe("Rahul Varghese");
    expect(cleanDisplayName("Rahul\tV")).toBe("Rahul V");
    expect(cleanDisplayName(null)).toBe("");
    expect(cleanDisplayName("x".repeat(NAME_MAX + 5))).toHaveLength(NAME_MAX);
  });

  it("says Join Flat 4B from a join link, else Continue", () => {
    expect(nameStepAction(null)).toBe("Continue");
    expect(nameStepAction({ groupName: "Flat 4B", inviterFirstName: "Anu", memberCount: 5 })).toBe("Join Flat 4B");
  });

  it("titles the join card for someone on their way in", () => {
    const flat: JoinPreviewPublic = { groupName: "Flat 4B", inviterFirstName: "Anu", memberCount: 5 };
    expect(joinCard(flat, { joining: true })).toEqual({
      groupName: "Flat 4B",
      title: "You're joining Flat 4B",
      subtitle: "Anu invited you · 5 people are in",
    });
    expect(joinCard(flat, { joining: false }).title).toBe("Sign in to join Flat 4B");
  });
});

describe("the Name step in the step machine", () => {
  it("follows a sign-in with no name, prefilled from the email", () => {
    const s = signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "rahul.varghese@example.com" });
    expect(s.step).toBe("name");
    expect(s.name).toBe("Rahul Varghese");
    expect(s.email).toBe("rahul.varghese@example.com");
    expect(s.notice).toBeNull();
    expect(canSaveName(s)).toBe(true);
  });

  it("goes back to the start when the session ends on the Name step", () => {
    const s = signInReducer(signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "anu@example.com" }), { type: "back" });
    expect(s).toEqual(INITIAL_SIGN_IN);
  });

  it("takes a given name over the email's", () => {
    const s = signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "rv@example.com", name: "  Rahul  V " });
    expect(s.name).toBe("Rahul V");
  });

  it("saves only a name, once at a time", () => {
    let s = signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "anu@example.com" });
    s = signInReducer(s, { type: "name", value: "   " });
    expect(canSaveName(s)).toBe(false);
    s = signInReducer(s, { type: "name", value: "Anu K" });
    expect(canSaveName(s)).toBe(true);
    s = signInReducer(s, { type: "busy", busy: "save" });
    expect(canSaveName(s)).toBe(false);
    // Not on another step.
    expect(canSaveName(signInReducer(INITIAL_SIGN_IN, { type: "name", value: "Anu" }))).toBe(false);
  });

  it("keeps the field to the longest name", () => {
    const s = signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "anu@example.com" });
    expect(signInReducer(s, { type: "name", value: "y".repeat(NAME_MAX + 20) }).name).toHaveLength(NAME_MAX);
  });

  it("after a failed save, says why and offers to do it later; typing clears the message", () => {
    let s = signInReducer(INITIAL_SIGN_IN, { type: "ask_name", email: "anu@example.com" });
    expect(s.nameSaveFailed).toBe(false);
    s = signInReducer(s, { type: "busy", busy: "save" });
    s = signInReducer(s, { type: "name_refused", notice: { tone: "error", text: NAME_SAVE_FAILED_NOTICE } });
    expect(s.busy).toBeNull();
    expect(s.nameSaveFailed).toBe(true);
    expect(s.notice?.text).toBe(NAME_SAVE_FAILED_NOTICE);
    expect(canSaveName(s)).toBe(true); // try again
    s = signInReducer(s, { type: "name", value: "Anu K" });
    expect(s.notice).toBeNull();
    expect(s.nameSaveFailed).toBe(true);
    // Saving again clears the old message.
    s = signInReducer(signInReducer(s, { type: "name_refused", notice: { tone: "error", text: "x" } }), { type: "busy", busy: "save" });
    expect(s.notice).toBeNull();
  });
});

describe("saving the name: the API's answers", () => {
  it("a 401 means the session ended", () => {
    expect(saveNameOutcome({ code: "unauthenticated" }, 401)).toEqual({ kind: "signed_out" });
  });

  it("says why anything else failed", () => {
    expect(saveNameOutcome({ code: "validation_failed" }, 400)).toEqual({
      kind: "refused",
      notice: { tone: "error", text: NAME_INVALID_NOTICE },
    });
    expect(NAME_INVALID_NOTICE).toBe(`That name can't be used. Keep it under ${NAME_MAX} characters.`);
    expect(saveNameOutcome({ code: "network_error" }, 0)).toEqual({ kind: "refused", notice: { tone: "error", text: NETWORK_NOTICE } });
    expect(saveNameOutcome({ code: "internal_error" }, 500)).toEqual({
      kind: "refused",
      notice: { tone: "error", text: NAME_SAVE_FAILED_NOTICE },
    });
  });
});

describe("first run: who is asked for a name, and never in a loop", () => {
  const nameless = { id: "usr_1", email: "rahul@example.com", displayName: null };
  const named = { ...nameless, displayName: "Rahul Varghese" };

  it("a profile needs a name when it has none, or only spaces", () => {
    expect(needsName(nameless)).toBe(true);
    expect(needsName({ displayName: "   " })).toBe(true);
    expect(needsName({})).toBe(true);
    expect(needsName(named)).toBe(false);
    // No profile (not read yet) is not a reason to ask.
    expect(needsName(null)).toBe(false);
    expect(needsName(undefined)).toBe(false);
  });

  it("SplitEco: the Name step only for a profile read with no name; anything else goes on", () => {
    expect(afterOAuthPath({ ok: true, user: nameless }, "/join/KTCH2345")).toBe("/login?step=name&next=%2Fjoin%2FKTCH2345");
    expect(afterOAuthPath({ ok: true, user: nameless }, null)).toBe("/login?step=name");
    // SplitEco brought a name: straight on.
    expect(afterOAuthPath({ ok: true, user: named }, "/join/KTCH2345")).toBe("/join/KTCH2345");
    // A read that fails never traps anyone on the Name step.
    expect(afterOAuthPath({ ok: false, status: 503 }, "/join/KTCH2345")).toBe("/join/KTCH2345");
    expect(afterOAuthPath({ ok: false, status: 0 }, null)).toBe("/home");
    expect(afterOAuthPath({ ok: true, user: nameless }, "https://evil.example")).toBe("/login?step=name");
  });

  it("?step=name: asks only when the read says there is no name", () => {
    expect(nameCheck({ ok: true, user: nameless })).toEqual({ kind: "ask", userId: "usr_1", email: "rahul@example.com" });
    expect(nameCheck({ ok: true, user: named })).toEqual({ kind: "go" });
    expect(nameCheck({ ok: false, status: 500 })).toEqual({ kind: "go" });
    expect(nameCheck({ ok: false, status: 0 })).toEqual({ kind: "go" });
    expect(nameCheck({ ok: false, status: 401 })).toEqual({ kind: "signed_out" });
  });

  it("the kitchen asks once per person per device, and only after a successful read", () => {
    expect(firstRunRedirect({ ok: true, user: nameless }, null, "/home")).toBe("/login?step=name");
    expect(firstRunRedirect({ ok: true, user: nameless }, "usr_someone_else", "/join/KTCH2345")).toBe(
      "/login?step=name&next=%2Fjoin%2FKTCH2345",
    );
    // Asked already on this device: never again.
    expect(firstRunRedirect({ ok: true, user: nameless }, "usr_1", "/home")).toBeNull();
    // Not read yet, or the read failed: nothing.
    expect(firstRunRedirect(null, null, "/home")).toBeNull();
    expect(firstRunRedirect({ ok: false, status: 503 }, null, "/home")).toBeNull();
    // Named: nothing.
    expect(firstRunRedirect({ ok: true, user: named }, null, "/home")).toBeNull();
  });

  it("cannot loop: kitchen → Name step whose read fails → back → not asked again", () => {
    let asked: string | null = null;
    // 1. The kitchen reads the profile, remembers the ask, and redirects.
    const to = firstRunRedirect({ ok: true, user: nameless }, asked, "/pantry");
    expect(to).toBe("/login?step=name&next=%2Fpantry");
    asked = nameless.id;
    // 2. The Name step cannot read the profile: it goes straight back.
    const check = nameCheck({ ok: false, status: 503 });
    expect(check.kind).toBe("go");
    // 3. Back in the kitchen, the (cached) profile still has no name, but it was asked.
    expect(firstRunRedirect({ ok: true, user: nameless }, asked, "/pantry")).toBeNull();
  });
});
