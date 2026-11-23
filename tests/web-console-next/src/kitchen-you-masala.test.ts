import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { cooksAWeek } from "@web-console-next/components/kitchen/cooks";

// cookpool-masala TM-16: You — a centred header that opens your public profile, and your cooking card.
const you = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/you-home-ui.tsx`, "utf8");
const card = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/you-cooking-ui.tsx`, "utf8");

describe("You (TM-16)", () => {
  it("centres the avatar, whose pencil opens your public profile, over your name and @handle", () => {
    expect(you).toContain('<Link href="/you/profile" aria-label="Edit your public profile"');
    expect(you).toContain("<Pencil");
    expect(you).toContain("youSubline(handle, user.email)");
  });

  it("shows your cooking — dishes, recipes, eight weeks of cooks — opening Your cooks", () => {
    expect(you).toContain("<YouCookingCard meId={user.id} />");
    expect(card).toContain('href="/you/cooks"');
    expect(card).toContain(">dishes cooked<");
    expect(card).toContain(">recipes<");
    expect(cooksAWeek([], "usr_me", new Date())).toHaveLength(8);
  });

  it("keeps every row it had: sign-in and passkeys, notifications, AI, assistants, cooks, blocked, appearance, install, sign out", () => {
    for (const part of ["<AppearanceGroup />", "<InstallGroup />", "<YouSignOut />", "youGroups("]) expect(you).toContain(part);
  });
});
