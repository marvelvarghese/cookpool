"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { canPickStep, pickStep } from "./amount-picker";
import type { PickItem } from "./amount-picker";
import type { TickAmount, TickState } from "./tick-row";

/**
 * How much did you use? (cookpool-masala TM-6, the canvas's amount sheet): the
 * item with what is left, its units as one switch (its own measures first), and
 * one big − number + that steps the way Cookpool steps (½ of a big measure, 50 g).
 * No presets. Picking adds it to the tray; once picked the sheet offers Update and
 * Remove. The amount lives in the row's tick box, so the tile's chip and the Log
 * bar read the same thing.
 */
export interface AmountSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  left: string;
  item: PickItem | null;
  amount: TickAmount | null;
  picked: boolean;
  onBox: (next: TickState) => void;
  onPick: () => void;
  onRemove: () => void;
}

/** A count as the box takes it: "2", "0.5", "1.5". */
export function countText(count: number): string {
  return Number.isInteger(count) ? String(count) : String(Math.round(count * 1000) / 1000);
}

export function AmountSheet({ open, onOpenChange, name, left, item, amount, picked, onBox, onPick, onRemove }: AmountSheetProps) {
  const step = (delta: 1 | -1) => {
    if (!item || !amount) return;
    const next = pickStep(item, amount.pick, delta);
    onBox({ unit: next.unit, typed: next.rest ? "" : countText(next.count) });
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" aria-describedby={undefined} className="mx-auto max-w-xl rounded-t-[30px] border-x-0 bg-cp-card px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2.5">
        <div aria-hidden className="mx-auto mb-3.5 h-1.5 w-10 rounded-full bg-border" />
        <div className="flex items-center gap-3.5">
          <FoodIcon name={foodIconFor(name)} size={40} tile={60} />
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate text-xl font-extrabold">{name}</SheetTitle>
            <p className="text-[13px] font-semibold tabular-nums text-muted-foreground">{left} left</p>
          </div>
        </div>

        {amount ? (
          <>
            {amount.units.length > 1 ? (
              <div role="radiogroup" aria-label="Unit" className="mt-5 flex gap-1 rounded-2xl bg-muted p-1">
                {amount.units.map((u) => {
                  const on = u.id === amount.unit.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onBox({ unit: u.id, typed: "" })}
                      className={cn(
                        "h-10 min-w-0 flex-1 truncate rounded-xl px-2 text-[15px] font-bold transition-[background-color,color,box-shadow] duration-300",
                        on ? "bg-cp-card text-foreground shadow-[0_2px_8px_rgba(0,0,0,.08)]" : "text-muted-foreground",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      )}
                    >
                      {u.one}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Less"
                disabled={!item || !canPickStep(item, amount.pick, -1)}
                onClick={() => step(-1)}
                className="h-16 w-16 rounded-[22px] bg-background text-[28px] font-bold disabled:opacity-40 active:scale-95 motion-safe:transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                −
              </button>
              <p className="text-center tabular-nums" aria-live="polite">
                <span className="text-5xl font-extrabold tracking-tight">{amount.number}</span>
                <span className="ml-1.5 text-lg font-extrabold text-muted-foreground">{amount.word}</span>
              </p>
              <button
                type="button"
                aria-label="More"
                disabled={!item || !canPickStep(item, amount.pick, 1)}
                onClick={() => step(1)}
                className="h-16 w-16 rounded-[22px] bg-background text-[28px] font-bold disabled:opacity-40 active:scale-95 motion-safe:transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                +
              </button>
            </div>

            <div className="mt-6 flex gap-2.5">
              {picked ? (
                <button
                  type="button"
                  onClick={onRemove}
                  className="h-14 shrink-0 rounded-[18px] bg-cp-owe-tint px-5 text-base font-bold text-cp-owe focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Remove
                </button>
              ) : null}
              <button
                type="button"
                onClick={onPick}
                className="h-14 flex-1 rounded-[18px] bg-primary text-[17px] font-bold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {picked ? "Update" : "Add to used"}
              </button>
            </div>
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">Nothing to log from this one.</p>
        )}
      </SheetContent>
    </Sheet>
  );
}
