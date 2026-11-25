import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-6: Kitchen at desktop (design §5).
const web = `${cwd()}/../../apps/web-console-next/src`;
const read = (f: string) => readFileSync(`${web}/${f}`, "utf8");

describe("Kitchen at desktop (DK-6)", () => {
  it("lays the grid 3 across on the phone, 5 from 1024px and 6 from 1440px", () => {
    expect(read("components/kitchen/kitchen-grid-ui.tsx")).toContain(
      'className="cv-rise grid grid-cols-3 gap-x-2.5 gap-y-3.5 min-[1024px]:grid-cols-5 min-[1440px]:grid-cols-6"',
    );
  });

  it("docks the tray at the rail's foot from 1024px through a slot the rail adds", () => {
    const rail = read("components/kitchen/desktop-rail.tsx");
    expect(rail).toContain('<div id={RAIL_DOCK_ID} data-rail-dock="" />\n        <SessionBar rail />');
    const tray = read("components/kitchen/kitchen-tick-ui.tsx");
    const bar = tray.slice(tray.indexOf("export function KitchenLogBar"));
    expect(bar).toContain("const desk = useMinWidth(1024);");
    expect(bar).toContain("document.getElementById(RAIL_DOCK_ID)");
    expect(bar).toContain("if (desk && dock) {\n    return createPortal(");
    expect(bar).toContain('data-docked=""');
  });

  it("leaves the phone's tray as it was below 1024px", () => {
    const tray = read("components/kitchen/kitchen-tick-ui.tsx");
    const bar = tray.slice(tray.indexOf("export function KitchenLogBar"));
    const phone = bar.slice(bar.indexOf("  return (\n    <div\n      data-toast-above"));
    expect(phone).toContain('"sticky z-30 min-[900px]:bottom-6"');
    expect(phone).toContain('data-pick-tray="" className="flex h-16 items-center gap-2 rounded-[22px]');
    expect(phone).not.toContain("1024");
  });

  it("opens To buy and the cook list as panels, which are centred dialogs from 1024px", () => {
    expect(read("components/kitchen/to-buy-sheet-ui.tsx")).toContain('<CanvasPanel open={open} onClose={onClose} title="To buy">');
    expect(read("components/kitchen/cook-list-sheet-ui.tsx")).toContain('<CanvasPanel open={open} onClose={onClose} title="What can I cook?"');
  });

  it("caps an item, Add item, the list and the run at 720px, centred, from 1024px only, new frame only", () => {
    const kit = read("components/canvas/kit.tsx");
    expect(kit).toContain('export const CV_DESK_PAGE = "min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[720px]";');
    // Every class is behind 1024px, so 375px is unchanged.
    const cap = /CV_DESK_PAGE = "([^"]+)"/.exec(kit)?.[1] ?? "";
    for (const c of cap.split(" ")) expect(c.startsWith("min-[1024px]:")).toBe(true);
    const desk = read("components/kitchen/desk-page.tsx");
    expect(desk).toContain("if (!newFrame()) return <>{children}</>;");
    for (const p of ["[itemRef]/page.tsx", "new/page.tsx", "list/page.tsx", "run/page.tsx"]) {
      expect(read(`app/(kitchen)/pantry/${p}`)).toContain("<DeskPage>");
    }
  });
});
