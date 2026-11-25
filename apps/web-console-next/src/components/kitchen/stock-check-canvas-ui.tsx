"use client";

import * as React from "react";
import type { KitchenItem, StockCheckGone } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import type { MemberNames } from "./members";
import { pantryLabel, type ItemRef } from "./pantry";
import { useBack } from "./back-ui";
import { FoodIcon } from "./food-icon-ui";
import { FOOD_ICONS, FOOD_TINT_VAR, foodIconFor } from "./food-icons";
import { useCheckItem } from "./stock-check-data";
import {
  MORE_TEXT,
  checkDiff,
  checkMarks,
  checkOptions,
  checkAskNote,
  clampLevel,
  defaultGone,
  levelAt,
  levelKeyOf,
  levelPercent,
  levelText,
  levelValueText,
  stepLevel,
} from "./stock-check";

/** The board's title (StockCheck.dc.html). */
export const STOCK_CHECK_TITLE = "How much is really left?";

/** The label over the rows: "The books say 1 L · Where did the rest go?". */
export function booksSay(item: Pick<KitchenItem, "dimension" | "displayUnit" | "qtyLeftMilli">): string {
  return `The books say ${levelText(item, item.qtyLeftMilli)} · Where did the rest go?`;
}

/** The one button: "Save · 250 ml used"; for more, "Save · 750 ml left"; at Cookpool's level, "It's right". */
export function saveLabel(item: Pick<KitchenItem, "dimension" | "displayUnit" | "qtyBoughtMilli" | "qtyLeftMilli">, says: number): { label: string; same: boolean } {
  const diff = checkDiff(item, says);
  if (diff.kind === "same") return { label: "It's right", same: true };
  if (diff.kind === "less") return { label: `Save · ${diff.text} used`, same: false };
  return { label: `Save · ${levelText(item, says)} left`, same: false };
}

/** Which mark the level is nearest: it reads "¾ · about 750 ml". */
export function nearestMark(item: Pick<KitchenItem, "qtyBoughtMilli">, says: number): string {
  const marks = checkMarks(item);
  return marks.reduce((a, b) => (Math.abs(b.qtyMilli - says) < Math.abs(a.qtyMilli - says) ? b : a), marks[0]!).key;
}

/**
 * The stock check as the canvas draws it (cookpool-canvas CV-15,
 * StockCheck.dc.html): Back and "How much is really left?" (20/800); the
 * white card with the tall level (96×220, radius 28, the item's food icon on
 * it, a 4px line at the level) and its marks from Full to Empty, the nearest
 * one reading the amount; "The books say … · Where did the rest go?" over the
 * answers; then Save · 250 ml used. The check's write, Undo and options are
 * the PN-7 ones (useCheckItem, checkOptions).
 */
export function StockCheckCanvas({
  itemRef,
  item,
  meId,
  names,
  roster,
  canWrite,
}: {
  itemRef: ItemRef;
  item: KitchenItem;
  meId: string | null;
  names: MemberNames;
  /** The group's members, oldest first (null for your own item, or while they load). */
  roster: readonly string[] | null;
  canWrite: boolean;
}) {
  const checkItem = useCheckItem();
  const back = useBack();
  const [says, setSays] = React.useState(() => clampLevel(item, item.qtyLeftMilli));
  const [gone, setGone] = React.useState<StockCheckGone>(() => defaultGone(item));
  const idemKey = React.useRef(crypto.randomUUID());
  const group = item.pantry.kind === "group";
  const groupRoster = group ? roster : null;
  const diff = checkDiff(item, says);
  const options = checkOptions({ item, says, roster: groupRoster, meId, names });
  const askNote = checkAskNote(item, names);
  const option = options.find((o) => o.gone === gone) ?? options[0] ?? null;
  const save = saveLabel(item, says);
  const near = nearestMark(item, says);
  const waiting = group && roster === null && diff.kind === "less";

  const submit = () => {
    if (save.same || !meId) {
      back();
      return;
    }
    void checkItem({ ref: itemRef, item, says, gone: option?.gone ?? gone, option, roster: groupRoster, meId, names, idempotencyKey: idemKey.current });
    back();
  };

  return (
    <div data-cv="stock-check" className="flex w-full max-w-xl flex-col gap-4 pb-2">
      <header className="flex items-center gap-3">
        <button type="button" aria-label="Back" onClick={back} data-cv="back" className="cv-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[20px] font-extrabold">{STOCK_CHECK_TITLE}</h1>
          <p className="truncate text-[13px] font-semibold text-muted-foreground">{item.name} · {group ? item.pantry.name : "Personal"}</p>
        </div>
      </header>

      <div className="flex items-center gap-[22px] rounded-[24px] bg-card p-5">
        <Level item={item} says={says} onChange={setSays} />
        <div className="flex h-[220px] flex-1 flex-col justify-between">
          {checkMarks(item).map((m) => {
            const on = m.key === near;
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={says === m.qtyMilli}
                onClick={() => setSays(m.qtyMilli)}
                className={cn("cv-press cv-num text-left text-[14px]", on ? "font-extrabold text-foreground" : "font-semibold text-muted-foreground")}
              >
                {on ? `${m.label} · about ${levelText(item, says)}` : m.label}
              </button>
            );
          })}
        </div>
      </div>

      {diff.kind === "less" ? (
        <section aria-labelledby="where-heading" className="flex flex-col gap-3">
          <h2 id="where-heading" className="cv-num text-[12px] font-extrabold uppercase text-muted-foreground">{booksSay(item)}</h2>
          <div role="radiogroup" aria-labelledby="where-heading" className="rounded-[24px] bg-card px-3.5 py-1">
            {options.map((o, i) => {
              const on = option?.gone === o.gone;
              return (
                <button
                  key={o.gone}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setGone(o.gone)}
                  className={cn("cv-press flex w-full items-center gap-3 py-3.5 text-left", i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-bold">{o.title}</span>
                    {o.sub ? <span className="cv-num text-[12px] font-semibold text-muted-foreground">{o.sub}</span> : <Skeleton className="mt-1 h-3.5 w-24" />}
                  </span>
                  <span aria-hidden="true" className={cn("flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_2px]", on ? "shadow-[hsl(var(--primary))]" : "shadow-[hsl(var(--input))]")}>
                    {on ? <span className="h-[11px] w-[11px] rounded-full bg-primary" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          {askNote ? <p className="px-1 text-[13px] font-semibold text-cp-soon">{askNote}</p> : null}
        </section>
      ) : null}

      {diff.kind === "more" ? <p className="rounded-[24px] bg-card px-3.5 py-3 text-[15px] font-semibold text-muted-foreground">{MORE_TEXT}</p> : null}

      {canWrite ? (
        <div data-toast-above="" className="sticky bottom-[var(--cp-bottom-bar,calc(env(safe-area-inset-bottom)+5.75rem))] z-30 pt-3 min-[900px]:static min-[900px]:max-w-sm">
          <button
            type="button"
            disabled={waiting}
            onClick={submit}
            className={cn(
              "cv-press flex h-14 w-full items-center justify-center rounded-[18px] text-[16px] font-extrabold disabled:opacity-60",
              save.same ? "bg-muted text-foreground" : "bg-primary text-primary-foreground",
            )}
          >
            {save.label}
          </button>
        </div>
      ) : (
        <p className="px-1 text-sm text-muted-foreground">You only view {pantryLabel(item.pantry)}.</p>
      )}
    </div>
  );
}

/**
 * The tall level (96×220, radius 28): drag it, tap it, or focus it and use
 * the arrow keys — a slider whose value reads "750 ml of 2 L". The item's
 * food icon sits on it; a dashed line marks what Cookpool thinks.
 */
function Level({ item, says, onChange }: { item: KitchenItem; says: number; onChange: (milli: number) => void }) {
  const dragging = React.useRef(false);
  const fill = levelPercent(item, says);
  const thinks = levelPercent(item, item.qtyLeftMilli);
  const icon = foodIconFor(item.name);
  const setFrom = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.height <= 0) return;
    onChange(levelAt(item, (r.bottom - e.clientY) / r.height));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${item.name} left`}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={item.qtyBoughtMilli}
      aria-valuenow={says}
      aria-valuetext={levelValueText(item, says)}
      onKeyDown={(e) => {
        const key = levelKeyOf(e.key);
        if (!key) return;
        e.preventDefault();
        onChange(stepLevel(item, says, key));
      }}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setFrom(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) setFrom(e);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      data-cv="level"
      className="relative h-[220px] w-24 shrink-0 cursor-ns-resize touch-none select-none overflow-hidden rounded-[28px] bg-[hsl(var(--cp-line))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 transition-[height] duration-100" style={{ height: `${fill}%`, background: FOOD_TINT_VAR[FOOD_ICONS[icon].tint] }} />
      <span aria-hidden="true" className="absolute inset-x-0 border-t-2 border-dashed border-input" style={{ bottom: `${thinks}%` }} />
      <span aria-hidden="true" className="absolute inset-x-0 h-1 bg-primary transition-[bottom] duration-100" style={{ bottom: `calc(${fill}% - 2px)` }} />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <FoodIcon name={icon} size={54} />
      </span>
    </div>
  );
}
