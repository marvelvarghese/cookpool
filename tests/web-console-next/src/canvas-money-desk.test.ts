import { readFileSync } from "node:fs";
import { cwd } from "node:process";

// cookpool-desktop DK-8: Money at desktop. Every change sits behind min-[1024px]:, so 375px is unchanged.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const money = read("components/kitchen/canvas-money-ui.tsx");
const views = read("components/kitchen/canvas-money-views.tsx");
const bill = read("components/kitchen/canvas-bill-ui.tsx");
const run = read("components/kitchen/list-run-ui.tsx");
const group = read("app/(kitchen)/money/group/page.tsx");
const add = read("app/(kitchen)/money/add-group/page.tsx");

describe("Money at desktop (DK-8)", () => {
  it("keeps the phone classes and adds desktop ones only behind 1024px", () => {
    expect(money).toContain('className="mx-auto flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-background text-foreground min-[1024px]:');
    expect(views).toContain('<div className="flex h-[250px] flex-col bg-card p-5 min-[1024px]:');
    expect(money).toContain("CanvasSplit");
    expect(money).toContain("<CanvasPanel open={!!openView}");
  });
  it("caps the pane's content at 640px", () => {
    expect(money).toContain("min-[1024px]:max-w-[640px]");
  });
  it("Paid a bill is a centred 720px page with the Save held at its foot", () => {
    expect(bill).toContain("max-w-[480px] flex-col gap-3.5 bg-background pb-36 text-foreground min-[1024px]:max-w-[720px]");
    expect(bill).toContain("fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px]");
    expect(bill).toContain("min-[1024px]:sticky");
  });
  it("What did you buy is two columns, the save at the right foot", () => {
    expect(run).toContain("min-[1024px]:grid-cols-[minmax(0,1fr)_380px]");
    expect(run).toMatch(/data-bought-col="lines" className="contents /);
    expect(run).toMatch(/data-bought-col="split" className="contents /);
    expect(run.indexOf('data-bought-col="split"')).toBeLessThan(run.indexOf("boughtSaveLabel(view.count"));
    expect(run).toContain("fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[480px]");
  });
  it("/money/add-group is capped at 720px (/money/group only redirects now)", () => {
    expect(add).toContain("min-[1024px]:max-w-[720px]");
    expect(group).not.toContain("max-w-[720px]");
  });
});
