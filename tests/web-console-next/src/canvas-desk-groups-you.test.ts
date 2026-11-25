import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-9: a group's page and You at desktop. Every change sits behind 1024px, so 375px is unchanged.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const group = read("components/kitchen/canvas-group-ui.tsx");
const you = read("components/kitchen/canvas-you-ui.tsx");

describe("A group's page at desktop (DK-9)", () => {
  it("is the head and tabs beside the open member, named ?open=member:<id>", () => {
    expect(group).toContain('<CanvasSplit open={paneOpen} label="Member"');
    expect(group).toContain("desk && paneMember ? `member:${paneMember}` : null");
    expect(group).toContain('parseSplitOpen(params?.get("open"), ["member"])');
    expect(group).toContain("<MemberPane ");
  });
  it("keeps the phone: the main's classes, the fixed + Add, the Money rows as links, the member sheet", () => {
    expect(group).toContain('className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background pb-[120px] text-foreground min-[1024px]:');
    expect(group).toContain("cv-press fixed inset-x-5 bottom-[calc(24px+env(safe-area-inset-bottom))] z-30");
    expect(group).toContain("<Link href={`/people/${encodeURIComponent(r.subjectId)}`}");
    expect(group).toContain('setSheet("member");');
    expect(group).toContain("{...(desk ? { onOpen: setPaneMember } : {})}");
  });
});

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
    expect(you).toContain('className="mx-auto flex w-full max-w-[480px] flex-col gap-4 pb-[120px] pt-5 text-foreground min-[1024px]:');
  });
});
