/**
 * cookpool-canvas CV-17 (the pantry routes): an item's page (`/pantry/<item>`),
 * Add item (`/pantry/new`), the shopping list (`/pantry/list`) and the
 * shopping run without a list (`/pantry/run`) are on the canvas kit in the
 * Main board's pushed look, keeping every feature (amounts, the finished and
 * usual picks, the receipt scan). Today's frame keeps its own markup.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { CanvasMiniStepper, CanvasPriceBox, CanvasPushedHeader, CanvasScanCard, cvChip, cvHeldButton } from "@web-console-next/components/canvas/kit";

const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const noop = () => undefined;

describe("the kit's pushed-screen pieces (CV-17)", () => {
  it("draws the round Back and the 22/800 title", () => {
    const html = renderToStaticMarkup(React.createElement(CanvasPushedHeader, { title: "Add item", onBack: noop }));
    expect(html).toContain('data-cv="pushed-header"');
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain("text-[22px] font-extrabold");
  });

  it("draws Scan the receipt as the board's card, the bought line's stepper and ₹ box", () => {
    expect(renderToStaticMarkup(React.createElement(CanvasScanCard, { onClick: noop }))).toContain("Scan the receipt");
    const step = renderToStaticMarkup(React.createElement(CanvasMiniStepper, { text: "2 L", label: "Milk", onLess: noop, onMore: noop, canLess: false }));
    expect(step).toContain("h-[38px]");
    expect(step).toContain('aria-label="Less Milk"');
    expect(step).toMatch(/disabled=""/);
    const price = renderToStaticMarkup(React.createElement(CanvasPriceBox, { prefix: "₹", value: "68", label: "Price of Milk", onChange: noop, invalid: true }));
    expect(price).toContain('aria-invalid="true"');
    expect(cvChip(true)).toContain("bg-primary");
    expect(cvHeldButton(true)).toContain("h-[58px]");
  });
});

describe("the pantry routes on the canvas (CV-17)", () => {
  it("the item page is one column on the kit, Move a sheet, History a rows card", () => {
    const page = read("app/(kitchen)/pantry/[itemRef]/page.tsx");
    const view = page.slice(page.indexOf("function NewItemView"), page.indexOf('/** "1 glass = 250 ml"'));
    expect(view).toContain('data-cv="item"');
    expect(view).toContain("<CanvasBackButton");
    expect(view).toContain("<CanvasFoodTile name={foodIconFor(item.name)} size={60} />");
    expect(view).not.toContain("min-[900px]:grid-cols");
    expect(view).toContain("<MoveCard {...ctx} canvas />");
    expect(page).toContain('<CanvasPanel open={picking} onClose={stop}');
    expect(page).toContain("className={CV_CARD_FOOT}");
    // Today's frame keeps its page.
    expect(page).toContain("function TodayItemView");
  });

  it("Add item has the canvas's own look in the new frame, today's form otherwise", () => {
    const page = read("app/(kitchen)/pantry/new/page.tsx");
    expect(page).toContain('data-cv="add-item"');
    expect(page).toContain('<CanvasPickRow label="Put it in"');
    expect(page).toContain("cvHeldButton(true)");
    expect(page).toContain("<MeasureAccordionBox");
    expect(page).toContain("<PayerPicker");
    expect(page).toContain('<h1 className={K_TITLE}>Add item</h1>');
  });

  it("the shopping list keeps its amounts and Take off the list, on rows cards", () => {
    const ui = read("components/kitchen/shopping-list-ui.tsx");
    expect(ui).toContain('data-cv="shopping-list"');
    expect(ui).toContain("<TickRow");
    expect(ui).toContain("Take off the list");
    expect(ui).toContain("<CanvasFoodTile name={foodIconFor(s.name)} size={38} />");
    expect(ui).not.toMatch(/K_ROWS|K_TITLE|RING/);
  });

  it("the shopping run keeps Finished / You usually buy and the receipt scan, in the bought line's look", () => {
    const run = read("components/kitchen/shopping-run-ui.tsx");
    expect(run).toContain('data-cv="shopping-run"');
    expect(run).toContain("<CanvasScanCard");
    expect(run).toContain("<ReceiptResult");
    expect(run).toContain("<RunLineEditor");
    expect(run).not.toMatch(/K_ROWS|K_TITLE|MAIN_BUTTON/);
    const editor = read("components/kitchen/run-line-editor-ui.tsx");
    expect(editor).toContain("<CanvasMiniStepper");
    expect(editor).toContain("<CanvasPriceBox");
    expect(editor).toContain('title="Goes to"');
  });

  it("drops the item page's pre-canvas ring, Runs out and Who had it cards", () => {
    const parts = read("components/kitchen/item-page-ui.tsx");
    expect(parts).not.toMatch(/function (LevelRingCard|RunOutCard|WhoHadItCard)/);
  });
});
