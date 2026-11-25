"use client";

import * as React from "react";
import type { KitchenDish } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { shareKey, shareTarget } from "@/lib/transitions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { RepeatButton } from "./row-gestures-ui";
import { useMinWidth } from "./use-min-width";
import type { SplitView, WhoRow } from "./dish";
import { servingOf, servingText } from "./dish";
import { dishBar, dishHeadLine, dishStatus, finalizeLabel, hadRows, leftoversRow, myHad, rowAmount } from "./canvas-dish";

export interface DishMenuItem {
  key: string;
  label: string;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

/** A row's −/+ while portions are being set (the cook's Set portions or Correct it, or anyone's step on an open dish). */
export interface RowStep {
  value: number;
  max: number;
  onStep: (delta: 1 | -1) => void;
}

/**
 * The posted dish's page (cookpool-canvas CV-8, exactly the Main board's
 * dish morph): the white header with Back and the status pill, the dish's
 * icon, name and "Flat 4B · ₹108 · ₹9 a bowl", the portions-left bar by
 * person; How much did you have, − n + in the dish's measure, while it is
 * open; the rows with their cost and Leftovers; and the one button held at
 * the bottom — the cook's Finalize, a member's Done. Everything else the
 * page did (the "…" menu, Post and Split, Save as recipe) sits under the rows.
 */
export function CanvasDish({
  dish,
  isCook,
  cookName,
  groupName,
  split,
  rows,
  myHalf,
  myMax,
  onMyStep,
  stepFor,
  menu,
  onBack,
  button,
  editing,
  everyone,
  below,
  alert,
  wide: wideProp,
}: {
  dish: KitchenDish;
  isCook: boolean;
  cookName: string;
  groupName: string | null;
  split: SplitView;
  rows: readonly WhoRow[];
  /** Your half steps, or null when you can't claim. */
  myHalf: number | null;
  myMax: number;
  onMyStep: (delta: 1 | -1) => void;
  stepFor: (row: WhoRow) => RowStep | null;
  menu: readonly DishMenuItem[];
  onBack: () => void;
  /** The one button, or null for none. */
  button: { onClick: () => void; disabled: boolean; done: boolean; busy: boolean } | null;
  /** While portions are being set: the bar's two buttons replace the one. */
  editing: React.ReactNode;
  /** Everyone in the group shows, not only who had some: to count someone in. */
  everyone: boolean;
  below: React.ReactNode;
  alert: string | null;
  /** From 1024px: two columns (DK-7). Defaults to the window's width. */
  wide?: boolean;
}) {
  const auto = useMinWidth(1024);
  const wide = wideProp ?? auto;
  const status = dishStatus(dish, isCook, cookName);
  const bar = dishBar(dish, split, rows);
  const shown = editing || everyone ? rows : hadRows(rows);
  const left = leftoversRow(dish, split, isCook, cookName);
  const serving = servingOf(dish);
  const mine = myHalf !== null ? myHad(dish, myHalf) : null;
  const shared = dish.orgId !== null;

  const head = (
    <>
        {/* header */}
        <div className={cn(wide ? "rounded-[32px]" : "rounded-b-[32px]", "bg-card px-5 pb-5 pt-4")}>
          <div className="flex items-center justify-between">
            <button type="button" onClick={onBack} aria-label="Back" className="cv-press flex h-11 w-11 items-center justify-center rounded-full bg-background">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <div className="flex items-center gap-1.5">
              <span className={cn("flex h-[30px] items-center rounded-[15px] px-3 text-xs font-extrabold", status.done ? "bg-[hsl(var(--cp-owed-tint))] text-[hsl(var(--cp-owed))]" : "bg-cp-accent-tint text-cp-accent-text")}>{status.label}</span>
              {menu.length > 0 ? (
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label="More" className="cv-press flex h-11 w-11 items-center justify-center rounded-full bg-background text-lg font-extrabold">
                    ···
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-48 rounded-2xl p-1.5">
                    {menu.map((m) => (
                      <DropdownMenuItem key={m.key} onSelect={m.onSelect} disabled={m.disabled ?? false} className={cn("min-h-11 rounded-xl px-3 text-[15px] font-bold", m.destructive && "text-cp-expired focus:text-cp-expired")}>
                        {m.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-3.5">
            <FoodIcon name={foodIconFor(dish.name)} size={48} tile={72} />
            <div className="min-w-0 flex-1">
              <h1 {...shareTarget(shareKey("dish", dish.id), "title")} className="break-words text-[22px] font-extrabold">
                {dish.name}
              </h1>
              <p className="cv-num text-[13px] font-bold text-muted-foreground">{dishHeadLine(dish, groupName)}</p>
            </div>
          </div>
          {shared ? (
            <div className="mt-4">
              <div className="cv-num flex justify-between text-[13px] font-extrabold">
                <span>{bar.left}</span>
                <span className="text-muted-foreground">{bar.of}</span>
              </div>
              <div aria-hidden="true" className="mt-2 flex h-3.5 gap-[3px] overflow-hidden rounded-[7px] bg-cp-line">
                {bar.segs.map((g) => (
                  <div key={g.key} style={{ width: g.width, background: g.color }} className="transition-[width] duration-500 ease-[cubic-bezier(.3,1.25,.5,1)]" />
                ))}
              </div>
            </div>
          ) : null}
        </div>

    </>
  );
  const mineCard = (
    <>
          {mine && myHalf !== null && dish.state === "open" && !editing ? (
            <section aria-label="How much did you have?" className="rounded-[24px] bg-card p-3.5">
              <h2 className="text-[13px] font-extrabold text-muted-foreground">HOW MUCH DID YOU HAVE?</h2>
              <div className="mt-2.5 flex items-center justify-between">
                <RepeatButton aria-label="Less" disabled={myHalf <= 0} onStep={() => onMyStep(-1)} className="cv-press h-16 w-16 rounded-[22px] bg-background text-[28px] font-bold disabled:opacity-40">
                  −
                </RepeatButton>
                <div className="cv-num text-center">
                  <span key={myHalf} aria-live="polite" className="cv-bump inline-block text-[46px] font-extrabold tracking-[-0.03em]">{mine.value}</span>
                  <span className="ml-1.5 text-[17px] font-extrabold text-muted-foreground">{mine.unit}</span>
                  <div className="text-[13px] font-bold text-muted-foreground">{mine.cost}</div>
                </div>
                <RepeatButton aria-label="More" disabled={myHalf >= myMax} onStep={() => onMyStep(1)} className="cv-press h-16 w-16 rounded-[22px] bg-background text-[28px] font-bold disabled:opacity-40">
                  +
                </RepeatButton>
              </div>
            </section>
          ) : null}

    </>
  );
  const whoList = (
    <>
          {shared && (shown.length > 0 || left) ? (
            <ul aria-label="Who had some" className="rounded-[24px] bg-card px-3.5 py-1">
              {shown.map((r, i) => {
                const step = stepFor(r);
                const amt = rowAmount(dish, r, isCook);
                return (
                  <li key={r.subjectId} className={cn("flex min-h-[58px] items-center gap-3", i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
                    <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold", r.isMe ? "bg-[hsl(var(--cp-face-me))] text-[hsl(var(--cp-face-me-ink))]" : "bg-cp-accent-tint text-cp-accent-text")}>
                      {r.label.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-extrabold">{r.label}</span>
                      <span className="cv-num block truncate text-xs font-semibold text-muted-foreground">
                        {r.exactMinor !== null ? "a fixed amount" : servingText(r.half, serving)}
                        {r.by ? <> · {r.by}</> : null}
                      </span>
                    </span>
                    {step ? (
                      <span role="group" aria-label={`Portions for ${r.isMe ? "you" : r.label}`} className="flex items-center gap-1">
                        <RepeatButton aria-label={`Less for ${r.isMe ? "you" : r.label}`} disabled={step.value <= 0} onStep={() => step.onStep(-1)} className="cv-press h-11 w-11 rounded-[14px] bg-background text-xl font-bold disabled:opacity-40">−</RepeatButton>
                        <RepeatButton aria-label={`More for ${r.isMe ? "you" : r.label}`} disabled={step.value >= step.max} onStep={() => step.onStep(1)} className="cv-press h-11 w-11 rounded-[14px] bg-background text-xl font-bold text-primary disabled:opacity-40">+</RepeatButton>
                      </span>
                    ) : (
                      <span className={cn("cv-num shrink-0 text-[15px] font-extrabold", amt.owed ? "text-[hsl(var(--cp-owed))]" : "text-foreground")}>{amt.text}</span>
                    )}
                  </li>
                );
              })}
              {left && !editing ? (
                <li className={cn("flex min-h-[58px] items-center gap-3", shown.length > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cp-line">
                    <svg width="22" height="22" viewBox="0 0 24 24"><path d="M2 11h20a10 8 0 01-20 0z" fill="hsl(var(--muted-foreground))" /></svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-extrabold">Leftovers</span>
                    <span className="cv-num block truncate text-xs font-semibold text-muted-foreground">{left.portions} · {left.who}</span>
                  </span>
                  <span className="cv-num shrink-0 text-[15px] font-extrabold text-muted-foreground">{left.amount}</span>
                </li>
              ) : null}
            </ul>
          ) : null}

    </>
  );
  const alertLine = (
    <>
          {alert ? (
            <p role="alert" className="rounded-2xl bg-cp-expired-tint px-3.5 py-3 text-sm font-bold text-cp-expired">
              {alert}
            </p>
          ) : null}

    </>
  );
  const mainButton = button ? (
            <button
              type="button"
              onClick={button.onClick}
              disabled={button.disabled || button.busy}
              aria-busy={button.busy}
              className={cn("cv-press cv-num h-[58px] w-full rounded-[20px] text-[17px] font-extrabold text-primary-foreground", button.done ? "bg-cp-line text-muted-foreground" : "bg-primary", "disabled:opacity-60")}
            >
              {finalizeLabel(dish, isCook, myHalf ?? 0)}
            </button>
  ) : null;
  const foot = (
    <>
      {editing || button ? (
        <div data-toast-above="" className="sticky bottom-[var(--cp-bottom-bar,calc(env(safe-area-inset-bottom)+5.25rem))] z-30 bg-background px-5 pb-6 pt-3">
          {editing ?? (button ? mainButton : null)}
        </div>
      ) : null}
    </>
  );

  if (wide) {
    // Desktop (cookpool-desktop DK-7, design.md §5): the head | how much and who had some, the one button at the right column's foot.
    return (
      <div data-cv="dish" data-desktop="" className="grid min-h-dvh grid-cols-2 items-start gap-6 bg-background px-6 py-6">
        <div className="flex flex-col gap-3.5">
          {head}
          {below}
        </div>
        <div className="sticky top-6 flex flex-col gap-3.5">
          {mineCard}
          {whoList}
          {alertLine}
          {editing || button ? <div data-toast-above="">{editing ?? (button ? mainButton : null)}</div> : null}
        </div>
      </div>
    );
  }

  return (
    <div data-cv="dish" className="cv-rise -mx-4 -mt-3 flex min-h-dvh flex-col bg-background sm:-mx-6">
      <div className="flex-1 pb-28">
        {head}

        <div className="flex flex-col gap-3.5 px-5 py-4">
          {mineCard}
          {whoList}
          {alertLine}
          {below}
        </div>
      </div>

      {foot}
    </div>
  );
}
