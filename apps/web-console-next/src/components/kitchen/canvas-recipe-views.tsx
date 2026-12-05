"use client";

import * as React from "react";
import Link from "next/link";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import type { RecipeLineView, WhereTone } from "./canvas-recipe";

/**
 * The recipe page's parts, exactly the Recipe board (cookpool-canvas CV-9):
 * no reads or writes here, so each renders in tests. `recipe-ui.tsx` puts
 * them together over the data.
 */

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/** The board's round white back button (44), here a button: Back goes where you came from. */
export function CanvasBackButton({ onBack, label = "Back" }: { onBack: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onBack} className="cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  );
}

/** The header's pill (Share, Edit, Save): 44 tall, the cream ground, 14/800. */
export const RECIPE_PILL = "pressable inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-800 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white";


/** How much: HOW MUCH over "1 katori dal · serves", and − 4 + on the cream (44 tall, radius 14). */
export function HowMuchCard({ line, serves, canFewer, canMore, onFewer, onMore }: { line: string; serves: string; canFewer: boolean; canMore: boolean; onFewer: () => void; onMore: () => void }) {
  const key = "h-11 w-10 text-[20px] font-extrabold disabled:opacity-40";
  return (
    <div data-cv="how-much" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821] px-4 py-3.5">
      <span className="min-w-0">
        <span className="block text-[12px] font-extrabold text-muted-foreground">HOW MUCH</span>
        <span className="cv-num block truncate text-[15px] font-bold">{line}</span>
      </span>
      <span role="group" aria-label="Servings" className="flex h-11 shrink-0 items-center gap-1 rounded-[14px] bg-background">
        <button type="button" aria-label="Fewer" disabled={!canFewer} onClick={onFewer} className={key}>−</button>
        <span aria-live="polite" className="cv-num min-w-6 text-center text-[18px] font-extrabold">{serves}</span>
        <button type="button" aria-label="More" disabled={!canMore} onClick={onMore} className={key}>+</button>
      </span>
    </div>
  );
}

const WHERE_TONE: Record<WhereTone, string> = { have: "text-cp-owed", get: "text-cp-owe", quiet: "text-muted-foreground" };

/** The ingredients: one card, each line on its food tile (42) with where it is, and its amount (14/800). A missing line's tap puts it on To buy. */
export function RecipeLines({ lines, onNeed }: { lines: readonly RecipeLineView[]; onNeed?: (name: string) => void }) {
  return (
    <ul data-cv="recipe-lines" aria-label="Ingredients" className="rounded-2xl border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821] px-3.5 py-1">
      {lines.map((l, i) => {
        const where = l.where ? (
          l.where.addable && onNeed ? (
            <button type="button" onClick={() => onNeed(l.name)} className={cx("block text-left text-[12px] font-semibold", WHERE_TONE[l.where.tone])}>{l.where.text}</button>
          ) : (
            <span className={cx("block text-[12px] font-semibold", WHERE_TONE[l.where.tone])}>{l.where.text}</span>
          )
        ) : null;
        return (
          <li key={l.position} className={cx("flex items-center gap-3 py-2.5", i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
            <FoodIcon name={foodIconFor(l.name)} tile={42} size={26} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{l.name}</span>
              {where}
            </span>
            <span className="cv-num shrink-0 text-[14px] font-extrabold">{l.amount}</span>
          </li>
        );
      })}
    </ul>
  );
}

export interface RecipeStepView {
  number: number;
  text: string;
  /** "8–10 min · hands off" at this size, quietly under the step; null for none. */
  sub: string | null;
}

/** STEPS · 5, each numbered on the tint (24, 12/800) beside its words (14/600). */
export function RecipeSteps({ steps }: { steps: readonly RecipeStepView[] }) {
  return (
    <section data-cv="recipe-steps" aria-label="Steps" className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821] px-4 py-3.5">
      <h2 className="text-[12px] font-extrabold text-muted-foreground">STEPS · {steps.length}</h2>
      <ol className="flex flex-col gap-2.5">
        {steps.map((s) => (
          <li key={s.number} className="flex gap-2.5 text-[14px] font-semibold">
            <span aria-hidden="true" className="cv-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cp-accent-tint text-[12px] font-extrabold text-cp-accent-text">{s.number}</span>
            <span className="min-w-0">
              {s.text}
              {s.sub ? <span className="block text-[12px] font-semibold text-muted-foreground">{s.sub}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const BAR_BUTTON = "pressable flex h-14 items-center justify-center rounded-2xl text-[15px] font-bold";

/** The foot: Plan (white) and Start step by step (filled), 1 : 2; Start cooking alone for a recipe without steps. */
export function RecipeBar({ planHref, startHref, stepByStep }: { planHref: string | null; startHref: string; stepByStep: boolean }) {
  return (
    <div data-toast-above="" data-cv="recipe-bar" className={cx("grid gap-2.5", planHref ? "grid-cols-[1fr_2fr]" : "grid-cols-1")}>
      {planHref ? <Link href={planHref} className={cx(BAR_BUTTON, "border border-slate-200 bg-white text-slate-800 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white")}>Plan</Link> : null}
      <Link href={startHref} className={cx(BAR_BUTTON, "bg-emerald-600 text-white shadow-md ks-dark:bg-emerald-500 ks-dark:text-slate-950")}>{stepByStep ? "Start step by step" : "Start cooking"}</Link>
    </div>
  );
}
