"use client";

import { KsRecipeCookScreen } from "@/components/ks/cook-ui";

/**
 * A recipe's cook page (cookpool-shared-kitchen KS-6, prototype `openCookPage`):
 * scale by the main ingredient, untick and edit lines, strike steps, run step
 * timers, Save tweaks and Cooked! (`KsRecipeCookScreen`). It is the recipe's
 * own static shell (`/recipes/_/cook`, the `[recipeId]` layout's).
 */
export default function RecipeCookPage() {
  return <KsRecipeCookScreen />;
}
