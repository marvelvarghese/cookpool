import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-9: You at desktop (a group has no page of its own since 2026-11-26). Every change sits behind 1024px, so 375px is unchanged.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const you = read("components/kitchen/canvas-you-ui.tsx");

describe("You at desktop (DK-9)", () => {
  it("is the menu beside the sheet's content, every sheet but Sign out in the pane", () => {
    expect(you).toContain('<CanvasSplit open={paneOpen} label="Settings"');
    expect(you).toContain('const inPane = desk && sheet !== null && sheet !== "signout";');
    expect(you).toContain("<CanvasMorph open={inPane}");
    expect(you).toContain('parseSplitOpen(params?.get("open"), ["sheet"])');
  });
  it("keeps the phone's one sheet with every body", () => {
    expect(you).toContain('<CanvasPanel open={sheet !== null} onClose={close} title={sheet ? YOU_SHEET_TITLE[sheet] : ""}');
    for (const body of ["<EditSheet", "<CookingSheet", "<SecurityBody", "<AppearanceSheet", "<AiSettingsBody", "<AssistantsBody", "<BlockedList", "<SignOutSheet"]) expect(you).toContain(body);
    expect(you).toContain('className="mx-auto flex w-full max-w-[480px] flex-col gap-3 pb-[100px] pt-2.5 text-foreground min-[1024px]:');
  });
});
