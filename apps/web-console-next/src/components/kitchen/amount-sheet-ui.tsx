"use client";

import { CanvasPortal, popoverStyle, useDesk, useDialogFocus, type CvAnchor } from "@/components/canvas/kit";
import { useDragToClose } from "@/components/canvas/drag-close";
import * as React from "react";
import type { KitchenItem } from "@saas/contracts/kitchen";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { canPickStep, pickStep } from "./amount-picker";
import type { PickItem } from "./amount-picker";
import { tickWrite, type TickAmount, type TickState } from "./tick-row";
import { amountAddLabel, amountBar } from "./kitchen-sheets";

/**
 * How much did you use? (cookpool-canvas CV-6, exactly the Main board's
 * AMOUNT SHEET): the item on its 60px tile with "{left} → {after}", the
 * before → after bar (now in the tint, after in the primary), its units as
 * one switch (its own measures first), one big − number + that steps the way
 * Cookpool steps, and Remove (once picked) beside Add to used / Update. The
 * amount lives in the row's tick box, so the tile's chip and the tray read
 * the same thing. From 1024px (cookpool-desktop DK-3) it is a popover anchored to the tapped
 * tile (`anchor`), or a centred dialog without one, and it holds the focus while open.
 */
export type AmountItem = PickItem & Pick<KitchenItem, "qtyLeftMilli" | "qtyBoughtMilli" | "dimension">;

export interface AmountSheetProps {
  open: boolean;
  onClose: () => void;
  name: string;
  item: AmountItem | null;
  amount: TickAmount | null;
  picked: boolean;
  onBox: (next: TickState) => void;
  onPick: () => void;
  onRemove: () => void;
  /** The tapped tile (desktop only): the popover sits beside it. */
  anchor?: CvAnchor | null;
}

/** A count as the box takes it: "2", "0.5", "1.5". */
export function countText(count: number): string {
  return Number.isInteger(count) ? String(count) : String(Math.round(count * 1000) / 1000);
}

const KEY = "cv-press h-16 w-16 rounded-[22px] bg-background text-[28px] font-bold disabled:opacity-40";

export function AmountSheet({ open, onClose, name, item, amount, picked, onBox, onPick, onRemove, anchor = null }: AmountSheetProps) {
  const desk = useDesk();
  const ref = React.useRef<HTMLDivElement>(null);
  useDialogFocus(open && desk, ref);
  // cookpool-native NV-7: on the phone it drags down to close, like every sheet.
  const veil = React.useRef<HTMLDivElement>(null);
  useDragToClose(ref, veil, !desk, onClose);
  const pop = desk && anchor !== null && typeof window !== "undefined";
  const style: React.CSSProperties | undefined = !desk
    ? { borderRadius: "30px 30px 0 0", padding: "10px 20px calc(26px + env(safe-area-inset-bottom))" }
    : pop ? popoverStyle(anchor, 360, { w: window.innerWidth, h: window.innerHeight }) : undefined;
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const step = (delta: 1 | -1) => {
    if (!item || !amount) return;
    const next = pickStep(item, amount.pick, delta);
    onBox({ unit: next.unit, typed: next.rest ? "" : countText(next.count) });
  };
  const bar = item ? amountBar(item, amount ? tickWrite(item, amount).qtyMilli : 0) : null;
  return (
    <CanvasPortal>
    <>
      <div ref={veil} aria-hidden="true" data-open={open} className="cv-sheet-veil" onClick={onClose} />
      <div ref={ref} tabIndex={desk ? -1 : undefined} role="dialog" aria-modal="true" aria-label="How much did you use" aria-hidden={!open} data-cv="amount-sheet" data-open={open} className={pop ? "cv-sheet cv-pop text-foreground" : "cv-sheet text-foreground"} style={style}>
        <span aria-hidden="true" className="cv-handle mx-auto mb-3.5 block h-[5px] w-10 rounded-[3px] bg-[hsl(var(--cp-line))]" />
        <div className="flex items-center gap-3.5">
          <FoodIcon name={foodIconFor(name)} size={40} tile={60} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-extrabold">{name}</h2>
            {bar ? (
              <p className="cv-num text-[13px] font-bold tabular-nums text-muted-foreground">
                {bar.left} → <span className="text-foreground">{bar.after}</span>
              </p>
            ) : null}
          </div>
        </div>
        {bar ? (
          <div aria-hidden="true" data-amount-bar="" className="relative mt-3.5 h-2.5 overflow-hidden rounded-[5px] bg-[hsl(var(--cp-line))]">
            <div className="absolute inset-y-0 left-0 bg-cp-accent-tint" style={{ width: bar.pctNow }} />
            <div className="absolute inset-y-0 left-0 rounded-[5px] bg-primary transition-[width] duration-[450ms] ease-[cubic-bezier(.3,1.25,.5,1)]" style={{ width: bar.pctAfter }} />
          </div>
        ) : null}

        {amount ? (
          <>
            {amount.units.length > 1 ? (
              <div role="radiogroup" aria-label="Unit" className="mt-[18px] flex gap-1 rounded-2xl bg-[hsl(var(--cp-line))] p-1">
                {amount.units.map((u) => {
                  const on = u.id === amount.unit.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onBox({ unit: u.id, typed: "" })}
                      className={`h-10 min-w-0 flex-1 truncate rounded-xl px-2 text-[15px] font-extrabold transition-[background-color,color,box-shadow] duration-300 ${on ? "bg-card text-foreground shadow-[0_2px_8px_rgba(0,0,0,.08)]" : "text-muted-foreground"}`}
                    >
                      {u.one}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="mt-4 flex items-center justify-between">
              <button type="button" aria-label="Less" disabled={!item || !canPickStep(item, amount.pick, -1)} onClick={() => step(-1)} className={KEY}>
                −
              </button>
              <p className="cv-num text-center tabular-nums" aria-live="polite">
                <span key={amount.number} className="cv-bump inline-block text-5xl font-extrabold tracking-[-0.03em]">{amount.number}</span>
                <span className="ml-1.5 text-lg font-extrabold text-muted-foreground">{amount.word}</span>
              </p>
              <button type="button" aria-label="More" disabled={!item || !canPickStep(item, amount.pick, 1)} onClick={() => step(1)} className={KEY}>
                +
              </button>
            </div>

            <div className="mt-[18px] flex gap-2.5">
              {picked ? (
                <button type="button" onClick={onRemove} className="cv-press h-14 shrink-0 rounded-[18px] bg-cp-owe-tint px-5 text-base font-extrabold text-cp-owe">
                  Remove
                </button>
              ) : null}
              <button type="button" onClick={onPick} className="cv-press h-14 flex-1 rounded-[18px] bg-primary text-[17px] font-extrabold text-primary-foreground">
                {amountAddLabel(picked)}
              </button>
            </div>
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">Nothing to log from this one.</p>
        )}
      </div>
    </>
    </CanvasPortal>
  );
}
