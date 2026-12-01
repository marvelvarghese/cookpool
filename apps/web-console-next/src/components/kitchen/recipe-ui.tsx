"use client";

import * as React from "react";
import Link from "./link";
import { useSearchParams } from "next/navigation";
import { BookOpen } from "lucide-react";
import type { KitchenRecipe } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { usePathParam } from "@/lib/page-param";
import { Button } from "@/components/ui/button";
import { KCard, K_BUTTON_QUIET } from "./kit";
import { useBack } from "./back-ui";
import { useStapleActions, useStaples } from "./kitchen-staples-data";
import { staplePantryOf } from "./kitchen-staples";
import { PERSONAL_PANTRY } from "./pantry";
import { howMuchLine, recipeLines, recipeMeta } from "./canvas-recipe";
import { CanvasBackButton, HowMuchCard, RECIPE_PILL, RecipeBar, RecipeHead, RecipeLines, RecipeSteps } from "./canvas-recipe-views";
import { savedCopyOf } from "./cook-hub";
import { WRITTEN_FACTOR, canEditRecipe, clampFactor, mainLineOf, parseRecipeRef, portionsAt, recipeEditHref, recipeHref, sessionHref, stepPortions } from "./recipes";
import { useCopyRecipe, useMyRecipes, useRecipe, useRecipeMatch, useSaveDishAsRecipe } from "./recipes-data";
import { canShareRecipe } from "./recipe-share";
import { ShareSheet } from "./recipe-share-ui";
import { FoodAsks } from "./food-ask-ui";
import { hasTimedSteps, recipePlanHref, stepRows } from "./guided-steps";
import { LongPrepCard } from "./long-prep-ui";
import { RecipeNotFound, RecipeSkeleton, SaveCopyView, UseAllChip } from "./recipe-views";
import { useKitchenRouter } from "./transition-ui";
import { useMinWidth } from "./use-min-width";

/**
 * A recipe, exactly the Recipe board (cookpool-canvas CV-9), `/recipes/[id]`,
 * in the new frame only: the white head (Back; Share and Edit for its owner,
 * Save for anyone else; the dish's tile, its name and "25 min · by you"),
 * How much (the main item at this size, − serves +, every line following),
 * the ingredients on their food tiles with where they are ("✓ In Flat 4B",
 * "Missing · add to To buy", which puts it on your own To buy), STEPS · n,
 * and the foot: Plan and Start step by step at this size.
 *
 * Kept from before, where the board has no place: Use all (under How much),
 * long prep (RC/GC-6), "Is Kanda onion onion?" (RC-8), and the share sheet.
 * `?f=450` opens it scaled; `?code=` lets a link holder read and match it.
 */
export function RecipeScreen() {
  const recipeId = parseRecipeRef(usePathParam("/recipes/:recipeId", "recipeId"));
  const searchParams = useSearchParams();
  const code = searchParams?.get("code") ?? null;
  const f = Number(searchParams?.get("f"));
  const initialFactor = Number.isFinite(f) && f > 0 ? clampFactor(f) : WRITTEN_FACTOR;
  if (!recipeId) return <RecipeNotFound />;
  return <RecipeLoader key={recipeId} recipeId={recipeId} code={code} initialFactor={initialFactor} />;
}

function RecipeLoader({ recipeId, code, initialFactor }: { recipeId: string; code: string | null; initialFactor: number }) {
  const recipe = useRecipe(recipeId, code);
  if (recipe.loading) return <RecipeSkeleton />;
  if (recipe.error?.code === "not_found") return <RecipeNotFound />;
  if (recipe.error || !recipe.data) {
    return (
      <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted-foreground">Couldn&apos;t load this recipe. {recipe.error?.message ?? ""}</p>
        <Button variant="ghost" className={K_BUTTON_QUIET} onClick={recipe.reload}>
          Try again
        </Button>
      </KCard>
    );
  }
  return <RecipeView recipe={recipe.data.recipe} code={code} initialFactor={initialFactor} />;
}

/** A value once it has stopped changing for `ms` (the factor, before the match is read again). */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    if (Object.is(settled, value)) return;
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms, settled]);
  return settled;
}

/** How long the factor must hold before the match is read again. */
export const MATCH_SETTLE_MS = 350;

function RecipeView({ recipe, code, initialFactor }: { recipe: KitchenRecipe; code: string | null; initialFactor: number }) {
  const [factor, setFactor] = React.useState(initialFactor);
  const settled = useSettled(factor, MATCH_SETTLE_MS);
  const match = useRecipeMatch(recipe.id, settled, code);
  const [sharing, setSharing] = React.useState(false);
  const wide = useMinWidth(1024);
  const back = useBack();
  const staples = useStaples();
  const stapleActions = useStapleActions();
  // "Missing · add to To buy" (the board's): onto your own To buy, as Kitchen's "+ yogurt".
  const need = (name: string) => {
    const p = staplePantryOf(staples.data, PERSONAL_PANTRY);
    if (p) void stapleActions.addToList(p, name);
  };

  const fewer = stepPortions(recipe, factor, -1);
  const more = stepPortions(recipe, factor, 1);
  const main = mainLineOf(recipe);
  const steps = stepRows(recipe, factor).map((r) => ({ number: r.number, text: r.text, sub: [r.time, r.handsOff ? "hands off" : null].filter(Boolean).join(" · ") || null }));
  const stepByStep = recipe.steps.length > 0;

  const actions = canEditRecipe(recipe) ? (
    <>
      {canShareRecipe(recipe) ? (
        <button type="button" onClick={() => setSharing(true)} className={RECIPE_PILL}>
          Share
        </button>
      ) : null}
      <Link href={recipeEditHref(recipe.id)} className={RECIPE_PILL}>
        Edit
      </Link>
    </>
  ) : recipe.mine ? null : (
    <SaveCopyButton recipe={recipe} code={code} />
  );

  const ingredients = (
    <>
      <HowMuchCard
          line={howMuchLine(recipe, factor)}
          serves={portionsAt(recipe, factor).label}
          canFewer={fewer !== factor}
          canMore={more !== factor}
          onFewer={() => setFactor(fewer)}
          onMore={() => setFactor(more)}
        />
        <UseAllChip recipe={recipe} factorMilli={factor} match={match.data} onFactor={setFactor} />
        <LongPrepCard recipe={recipe} code={code} />
        <RecipeLines lines={recipeLines(recipe, factor, match.data)} onNeed={need} />
        {!!match.error && !match.data ? (
          <button type="button" onClick={match.reload} className="min-h-11 self-start rounded-lg px-1 text-sm font-semibold text-cp-accent-text hover:underline">
            Check your kitchen again
          </button>
        ) : null}
        <FoodAsks recipe={recipe} match={match.data} />
    </>
  );

  return (
    <div data-cv="recipe" className="cv-rise -mx-4 -mt-3 flex min-h-dvh flex-col bg-background sm:-mx-6">
      <RecipeHead name={recipe.name} meta={recipeMeta(recipe)} icon={main?.name ?? recipe.name} back={<CanvasBackButton onBack={back} />} actions={actions} />
      {wide && stepByStep ? (
        // Desktop (cookpool-desktop DK-7, design.md §5): the ingredients | the steps, with the foot under the steps.
        <div data-desktop="" className="grid grid-cols-2 items-start gap-6 px-6 py-6">
          <div className="flex flex-col gap-3.5">
            {ingredients}
          </div>
          <div className="sticky top-6 flex flex-col gap-3.5">
            <RecipeSteps steps={steps} />
            <RecipeBar planHref={hasTimedSteps(recipe) ? recipePlanHref(recipe.id, factor, code) : null} startHref={sessionHref(recipe.id, factor)} stepByStep={stepByStep} />
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3.5 px-5 py-4">
            {ingredients}
            {stepByStep ? <RecipeSteps steps={steps} /> : null}
          </div>
          <RecipeBar planHref={hasTimedSteps(recipe) ? recipePlanHref(recipe.id, factor, code) : null} startHref={sessionHref(recipe.id, factor)} stepByStep={stepByStep} />
        </>
      )}
      {canShareRecipe(recipe) ? <ShareSheet recipe={recipe} open={sharing} onOpenChange={setSharing} /> : null}
    </div>
  );
}

/**
 * Save (not the owner): your own copy, Only me, "from Anu". It reads Saved at
 * once (the toast has Undo) and, once the server has written it — or when
 * you saved one before — opens your copy.
 */
function SaveCopyButton({ recipe, code }: { recipe: KitchenRecipe; code: string | null }) {
  const mine = useMyRecipes();
  const copy = useCopyRecipe();
  const [state, setState] = React.useState<{ kind: "idle" } | { kind: "saving" } | { kind: "saved"; id: string }>({ kind: "idle" });
  const existing = savedCopyOf(recipe.id, mine.data);
  const savedId = state.kind === "saved" ? state.id : existing;
  return <SaveCopyView savedId={state.kind === "saving" ? null : savedId} saving={state.kind === "saving"} onSave={() => {
    setState({ kind: "saving" });
    void copy({ recipe, code, onUndone: () => setState({ kind: "idle" }) }).then((r) => {
      setState((cur) => (cur.kind !== "saving" ? cur : r.ok ? { kind: "saved", id: r.data.recipe.id } : { kind: "idle" }));
    });
  }} />;
}

/**
 * Save as recipe, on a finished dish's page (new frame): the dish becomes a
 * recipe of yours — every ingredient a line at the amount used, its portions
 * the serves, the heaviest the main item — and the recipe opens.
 */
export function SaveAsRecipeButton({ dishId }: { dishId: string }) {
  const router = useKitchenRouter();
  const saveDish = useSaveDishAsRecipe();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="ghost"
        loading={busy}
        className={cn(K_BUTTON_QUIET, "h-12 gap-2 self-start")}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await saveDish(dishId);
          setBusy(false);
          if (r.ok) router.push(recipeHref(r.data.recipe.id));
          else if (r.error.reason !== "offline") setError(r.error.reason === "dish_not_open" ? "It was canceled, so there's nothing to save." : r.error.message);
        }}
      >
        <BookOpen className="h-[18px] w-[18px]" aria-hidden />
        Save as recipe
      </Button>
      {error ? (
        <p role="alert" className="rounded-xl bg-cp-expired-tint p-3 text-sm font-medium text-cp-expired">
          {error}
        </p>
      ) : null}
    </div>
  );
}

