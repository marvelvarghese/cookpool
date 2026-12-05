import { KS_PROFILE_HREF, KS_SETTINGS_ROWS, appearanceSubtitle, appearanceToast, shownLook } from "@web-console-next/components/ks/settings";

describe("KS-10 Settings & Profile", () => {
  it("reaches what the removed tabs did", () => {
    const hrefs = KS_SETTINGS_ROWS.map((r) => r.href);
    for (const h of ["/you/notifications", "/groups", "/you/cooks", "/community", "/explore", "/you/assistants", "/you/blocked", "/you/settings"]) expect(hrefs).toContain(h);
    expect(KS_SETTINGS_ROWS.map((r) => r.id)).toEqual(expect.arrayContaining(["install", "spliteco", "signout"]));
    expect(KS_SETTINGS_ROWS.at(-1)?.id).toBe("signout");
    expect(KS_PROFILE_HREF).toBe("/you/profile");
  });

  it("shows Light or Dark, System following the phone", () => {
    expect(shownLook("system", true)).toBe("dark");
    expect(shownLook("system", false)).toBe("light");
    expect(shownLook("light", true)).toBe("light");
    expect(appearanceSubtitle("dark")).toBe("Dark theme");
    expect(appearanceSubtitle("light")).toBe("Fresh light theme");
    expect(appearanceToast("dark")).toBe("Dark mode enabled");
    expect(appearanceToast("light")).toBe("Light mode enabled");
  });
});
