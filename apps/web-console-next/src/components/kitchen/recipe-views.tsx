"use client";

import * as React from "react";
import { KS_SURFACE, KsPushedScreen, ksButtonClass } from "@/components/ks";
import Link from "./link";
import { BookOpen, ChevronDown, ListOrdered } from "lucide-react";
import { RECIPE_PILL } from "./canvas-recipe-views";
import type { KitchenRecipe, RecipeMatchResponse } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { K_ROWS, K_SECTION } from "./kit";
import { GuidedStepItem } from "./guided-views";
import type { StepRow } from "./guided-steps";
import { recipeHref, useAllFor } from "./recipes";

/**
 * The recipe page's parts as they draw (cookpool-recipes RC-5, the canvas's
 * `Recipe`), from what was read: no reads or writes here, so each is
 * rendered in tests. `recipe-ui.tsx` puts them together over the data.
 */

/** Save, Saved (on its way), or Saved opening your copy: the head's pill (CV-9, the Recipe board's Share slot). */
export function SaveCopyView({ savedId, saving, onSave }: { savedId: string | null; saving: boolean; onSave: () => void }) {
  if (savedId) {
    return (
      <Link href={recipeHref(savedId)} className={RECIPE_PILL}>
        Saved
        <span className="sr-only"> · open your copy</span>
      </Link>
    );
  }
  if (saving) {
    return (
      <span role="status" aria-busy className={RECIPE_PILL}>
        Saved
      </span>
    );
  }
  return (
    <button type="button" onClick={onSave} className={RECIPE_PILL}>
      Save
    </button>
  );
}

/** "Use all 450 g you have" (its main item, from your pantries), quiet; nothing when it would change nothing. */
export function UseAllChip({
  recipe,
  factorMilli,
  match,
  onFactor,
}: {
  recipe: Pick<KitchenRecipe, "lines">;
  factorMilli: number;
  match: Pick<RecipeMatchResponse, "lines"> | null;
  onFactor: (factorMilli: number) => void;
}) {
  const useAll = useAllFor(recipe, factorMilli, match);
  if (!useAll) return null;
  return (
    <button
      type="button"
      onClick={() => onFactor(useAll.factorMilli)}
      className="inline-flex min-h-11 items-center self-start rounded-full bg-cp-accent-tint px-3.5 text-sm font-medium text-cp-accent-text transition-colors hover:bg-cp-accent-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {useAll.text}
    </button>
  );
}

/**
 * Steps, one card of rows numbered on the tint (RV-16, the canvas's
 * `RvRecipe`). Open (`initiallyOpen`, the recipe page), it is the heading
 * "Steps · N" with The plan beside it and every step a row; folded (a
 * recipe's link), "Steps · N" opens it. With `rows` (cookpool-guided GC-6)
 * each step also shows its flame, its range at the page's size, what to
 * watch for, Hands off and the learned badge, quietly.
 */
export function StepsSection({
  steps,
  rows,
  planHref,
  initiallyOpen = false,
}: {
  steps: readonly string[];
  rows?: readonly StepRow[] | undefined;
  planHref?: string | null | undefined;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(initiallyOpen);
  const id = React.useId();
  const heading = (
    <span className={K_SECTION}>
      Steps <span className="font-normal text-muted-foreground">· {steps.length}</span>
    </span>
  );
  return (
    <section aria-label="Steps" className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        {initiallyOpen ? (
          <h2 className="flex min-h-11 flex-1 items-center">{heading}</h2>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((o) => !o)}
            className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {heading}
            <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        )}
        {planHref ? (
          <Link
            href={planHref}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-[14px] bg-cp-accent-tint px-3.5 text-sm font-medium text-cp-accent-text transition-colors hover:bg-cp-accent-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ListOrdered className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            The plan
          </Link>
        ) : null}
      </div>
      {open && rows ? (
        <ol id={id} className={K_ROWS}>
          {rows.map((row) => (
            <GuidedStepItem key={row.position} row={row} />
          ))}
        </ol>
      ) : open ? (
        <ol id={id} className={K_ROWS}>
          {steps.map((text, i) => (
            <li key={i} className="flex items-start gap-3 px-4 py-3">
              <span aria-hidden className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-cp-accent-tint text-[13px] font-medium text-cp-accent-text">
                {i + 1}
              </span>
              <span className="text-[15px] font-normal leading-snug">{text}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export function RecipeNotFound() {
  return (
    <KsPushedScreen title="Recipe">
      <div className={cn("flex gap-4 rounded-2xl p-5", KS_SURFACE)}>
        <BookOpen className="mt-0.5 h-6 w-6 shrink-0 text-slate-400" aria-hidden />
        <div className="min-w-0 space-y-3">
          <h2 className="font-ks-display text-lg font-bold">This recipe isn&apos;t here</h2>
          <Link href="/cook" className={ksButtonClass("secondary")}>
            Cook
          </Link>
        </div>
      </div>
    </KsPushedScreen>
  );
}

export function RecipeSkeleton() {
  return (
    <KsPushedScreen>
      <div className="flex flex-col gap-4" aria-hidden>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-[184px] w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </KsPushedScreen>
  );
}

