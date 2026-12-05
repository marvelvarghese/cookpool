"use client";

import * as React from "react";
import Link from "./link";
import { Link2Off } from "lucide-react";
import type { KitchenRecipe } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { CV_LINE, CV_ROW_SUB, CV_ROW_TITLE, CanvasLineTile, cvRowButton } from "../canvas/kit";
import { Face } from "./faces-ui";
import { foodIconFor } from "./food-icons";
import { recipeHref } from "./recipes";
import { RecipeSteps } from "./canvas-recipe-views";
import { FoodIcon } from "./food-icon-ui";
import { KsPushedScreen } from "@/components/ks";
import { LINK_GONE_TEXT, linkSaveNote, linkSavedNote, sharedByText, servesLine, type LinkLine, type LinkSave } from "./recipe-share";

/**
 * The link page's parts as they draw (cookpool-recipes RC-8, the canvas's
 * `ShareRecipe` "Opened from a link"), from what was read: no reads or
 * writes, so each is rendered in tests. `recipe-link-ui.tsx` puts them
 * together over the data.
 */

const TONE_INK: Record<NonNullable<LinkLine["tone"]>, string> = { have: "text-cp-owed", short: "text-cp-soon", missing: "text-cp-owe" };
const TONE_WORD: Record<NonNullable<LinkLine["tone"]>, string> = { have: "Have", short: "Short", missing: "Missing" };

/**
 * The page as it draws, from what was read (no reads or writes, so tests
 * render it). On the canvas kit since cookpool-canvas CV-17, in the Recipe
 * board's look: its white head (back, the dish's food tile, name, "Serves 2
 * · 20 min"), who shared it as a row, the ingredients card (each line on its
 * food tile, Have / Short / Missing in its colour, and the amount), the sum,
 * STEPS, and the one button held at the foot.
 */
export function RecipeLinkView({
  recipe,
  meId,
  lines,
  have,
  save,
  onSave,
  onUndo,
  onBack,
}: {
  recipe: Pick<KitchenRecipe, "id" | "name" | "servesHalf" | "minutes" | "mine" | "isSystem" | "ownerId" | "ownerName" | "steps">;
  meId: string | null;
  lines: readonly LinkLine[];
  have: { text: string; complete: boolean } | null;
  save: LinkSave;
  onSave: () => void;
  onUndo: () => void;
  /** The screen's Back (none when rendered on its own). */
  onBack?: (() => void) | undefined;
}) {
  const by = sharedByText(recipe);
  const names = new Map([[recipe.ownerId, recipe.isSystem ? "Cookpool" : recipe.ownerName]]);
  const steps = recipe.steps.map((text, i) => ({ number: i + 1, text, sub: null }));
  return (
    <KsPushedScreen
      title={recipe.name}
      subtitle={servesLine(recipe)}
      onBack={onBack}
      noBack={!onBack}
      header={
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 ks-dark:bg-amber-500/15">
          <FoodIcon name={foodIconFor(lines[0]?.name ?? recipe.name)} size={36} />
        </span>
      }
      footer={<LinkSaveBar recipe={recipe} save={save} onSave={onSave} onUndo={onUndo} />}
    >
      <div data-cv="recipe-link" className="flex flex-col gap-3.5 pt-1">
        <div className={cn("rounded-2xl px-3.5 border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821]", CV_LINE)}>
          <Face subjectId={recipe.ownerId} meId={meId} names={names} className="h-10 w-10 text-sm" />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate", CV_ROW_TITLE)}>{by.title}</span>
            <span className={cn("block truncate text-muted-foreground", CV_ROW_SUB)}>{by.sub}</span>
          </span>
        </div>

        <section aria-label="Ingredients" className="flex flex-col gap-2">
          <ul data-cv="rows-card" className="rounded-2xl px-3.5 py-1 border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821]">
            {lines.map((l, i) => (
              <li key={l.position} className={cn(CV_LINE, i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
                <CanvasLineTile icon={foodIconFor(l.name)} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate", CV_ROW_TITLE)}>{l.name}</span>
                  {l.tone ? <span className={cn("block", CV_ROW_SUB, TONE_INK[l.tone])}>{TONE_WORD[l.tone]}</span> : null}
                </span>
                <span className="cv-num shrink-0 text-[14px] font-extrabold">{l.amount}</span>
              </li>
            ))}
          </ul>
          {have ? <p className={cn("mx-1 cv-num", CV_ROW_SUB, have.complete ? "text-cp-owed" : "text-cp-soon")}>{have.text}</p> : null}
        </section>

        {steps.length > 0 ? <RecipeSteps steps={steps} /> : null}
      </div>
    </KsPushedScreen>
  );
}

const MAIN = "pressable flex h-14 w-full items-center justify-center rounded-2xl px-4 text-[15px] font-bold";

/** The one main button, held at the foot (the Recipe board's bar), and the line under it. */
function LinkSaveBar({
  recipe,
  save,
  onSave,
  onUndo,
}: {
  recipe: Pick<KitchenRecipe, "isSystem" | "ownerName">;
  save: LinkSave;
  onSave: () => void;
  onUndo: () => void;
}) {
  return (
    <div data-toast-above="" data-cv="recipe-bar" className="flex flex-col gap-1">
      {save.kind === "save" ? (
        <button type="button" onClick={onSave} className={cn(MAIN, "bg-emerald-600 text-white shadow-md ks-dark:bg-emerald-500 ks-dark:text-slate-950")}>
          Save to my recipes
        </button>
      ) : save.kind === "saved" ? (
        <button type="button" onClick={onUndo} className={cn(MAIN, "border border-slate-200 bg-white text-slate-500 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-slate-300")}>
          Saved · Undo
        </button>
      ) : (
        <Link href={recipeHref(save.kind === "had" ? save.copyId : save.recipeId)} className={cn(MAIN, "bg-emerald-50 text-emerald-700 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400")}>
          {save.kind === "had" ? "Open your copy" : "Open your recipe"}
        </Link>
      )}
      <p className={cn("text-center text-muted-foreground", CV_ROW_SUB)}>
        {save.kind === "save" ? (
          linkSaveNote(recipe)
        ) : save.kind === "saved" ? (
          save.copyId ? (
            <Link href={recipeHref(save.copyId)} className="inline-flex min-h-11 items-center font-extrabold text-primary">
              {linkSavedNote(recipe)}
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center">Saving your copy…</span>
          )
        ) : save.kind === "had" ? (
          "You saved it before"
        ) : (
          "Anyone with this link can see it"
        )}
      </p>
    </div>
  );
}

/** A dead, rotated or mistyped link: what happened, and the way back to Cook (a canvas card). */
export function LinkGone() {
  return (
    <div data-cv="card" className="flex gap-3.5 rounded-2xl p-4 border border-slate-200/80 bg-white ks-dark:border-white/10 ks-dark:bg-[#121821]">
      <Link2Off className="mt-0.5 h-6 w-6 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="font-ks-display text-[18px] font-bold">{LINK_GONE_TEXT}</h2>
        <p className={cn("mt-0.5 text-muted-foreground", CV_ROW_SUB)}>Ask for a new one.</p>
        <Link href="/cook" className={cn(cvRowButton(false), "mt-3")}>
          Cook
        </Link>
      </div>
    </div>
  );
}

export function LinkSkeleton() {
  return (
    <KsPushedScreen noBack>
      <div className="flex flex-col gap-3.5" aria-hidden>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-[62px] w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </KsPushedScreen>
  );
}
