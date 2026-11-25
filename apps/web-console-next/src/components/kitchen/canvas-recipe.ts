import type { KitchenRecipe, RecipeLineMatch, RecipeMatchResponse } from "@saas/contracts/kitchen";
import { availableText, lineAmountText, mainLineOf, minutesText, recipeByline } from "./recipes";

/**
 * The recipe page as the Recipe board draws it (cookpool-canvas CV-9): the
 * words only, so each is tested. `canvas-recipe-ui.tsx` draws them.
 */

/** Under the name: "25 min · by you" ("from Anu", "by Cookpool"). */
export function recipeMeta(recipe: Pick<KitchenRecipe, "minutes" | "isSystem" | "mine" | "source" | "ownerId" | "ownerName">): string {
  const by = recipeByline(recipe);
  return [recipe.minutes ? minutesText(recipe.minutes) : null, by.kind === "none" ? "by you" : by.text].filter(Boolean).join(" · ");
}

/** How much's line: "1 katori dal · serves" — the main item at this size — or "Serves" with none. */
export function howMuchLine(recipe: Pick<KitchenRecipe, "lines">, factorMilli: number): string {
  const main = mainLineOf(recipe);
  if (!main) return "Serves";
  return `${lineAmountText(main, factorMilli)} ${main.name.toLowerCase()} · serves`;
}

export type WhereTone = "have" | "get" | "quiet";

/** Where a line is (the board's second line): "✓ In Flat 4B", "Missing · add to To buy". */
export interface LineWhere {
  text: string;
  tone: WhereTone;
  /** A missing line's tap puts it on your own To buy. */
  addable: boolean;
}

/** A pantry as the board names it: your own is "Mine", a group's its name. */
function pantryWord(item: RecipeLineMatch["items"][number]): string {
  return item.pantry.kind === "group" ? item.pantry.name : "Mine";
}

export function lineWhere(line: { unit: string | null }, match: Pick<RecipeLineMatch, "status" | "availableMilli" | "items"> | null | undefined): LineWhere | null {
  if (!match) return null;
  switch (match.status) {
    case "have": {
      const names = [...new Set(match.items.map(pantryWord))];
      return { text: names.length === 0 ? "✓ Have it" : `✓ In ${names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`}`, tone: "have", addable: false };
    }
    case "short":
      return { text: line.unit ? `Short · you have ${availableText(match.availableMilli, line.unit)}` : "Short", tone: "get", addable: true };
    case "missing":
      return { text: "Missing · add to To buy", tone: "get", addable: true };
    case "always":
      return { text: "Always have", tone: "quiet", addable: false };
  }
}

/** Each line with where it is, at this size. */
export function recipeLines(recipe: Pick<KitchenRecipe, "lines">, factorMilli: number, match: Pick<RecipeMatchResponse, "lines"> | null) {
  const byPosition = new Map((match?.lines ?? []).map((l) => [l.position, l] as const));
  return recipe.lines.map((line) => ({
    position: line.position,
    name: line.name,
    amount: lineAmountText(line, factorMilli),
    where: lineWhere(line, byPosition.get(line.position)),
  }));
}

export type RecipeLineView = ReturnType<typeof recipeLines>[number];
