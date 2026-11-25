"use client";

import type { Pantry } from "@saas/contracts/kitchen";
import { CanvasChoiceRows, CanvasFoodTile, CanvasMiniStepper, CanvasPanel, CanvasPriceBox } from "../canvas/kit";
import { groupIconFor } from "./food-icons";
import { pantryChipLabel, pantryKey } from "./pantry";
import type { TickedLine } from "./shopping-run";

/**
 * A ticked line, opened (PN-6): the amount's − / +, the price (last time's
 * for that amount, editable) and the pantry chip with its choices. The
 * receipt's lines (AI-8) open the same editor. On the canvas kit since
 * cookpool-canvas CV-17, in the Main board's bought line: the small stepper
 * and the ₹ box on the cream, and the pantry chip opening a Goes to sheet.
 */
export function RunLineEditor({
  name,
  ticked,
  choosing,
  pantries,
  onStep,
  onPrice,
  onChoose,
  onPantry,
}: {
  name: string;
  ticked: TickedLine;
  choosing: boolean;
  pantries: readonly Pantry[];
  onStep: (delta: 1 | -1) => void;
  onPrice: (text: string) => void;
  onChoose: () => void;
  onPantry: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pb-3 pl-[52px]">
      <CanvasMiniStepper label={name} text={ticked.step.words} canLess={ticked.canLess} canMore={ticked.canMore} onLess={() => onStep(-1)} onMore={() => onStep(1)} />
      <CanvasPriceBox prefix={ticked.prefix} value={ticked.priceText} label={`Price of ${name}`} invalid={ticked.priceMinor === null} onChange={onPrice} />
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={choosing}
        aria-label={`${name} goes to ${ticked.pantryLabel} · change`}
        onClick={onChoose}
        className="cv-press min-h-10 max-w-full truncate rounded-[13px] bg-[hsl(var(--cp-owed-tint))] px-3 text-[13px] font-extrabold text-[hsl(var(--cp-owed))]"
      >
        {ticked.pantryLabel}
      </button>
      <CanvasPanel open={choosing} onClose={onChoose} title="Goes to">
        <CanvasChoiceRows
          label={`Where ${name} goes`}
          value={ticked.pantry}
          options={pantries.map((p) => ({ value: pantryKey(p), label: pantryChipLabel(p), leading: <CanvasFoodTile name={p.kind === "personal" ? "pot" : groupIconFor(p.name)} size={42} /> }))}
          onChange={onPantry}
        />
      </CanvasPanel>
    </div>
  );
}
