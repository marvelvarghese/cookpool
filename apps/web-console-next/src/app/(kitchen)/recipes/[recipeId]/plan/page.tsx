"use client";

import { PlanScreen } from "@/components/kitchen/plan-ui";

/**
 * A recipe's plan (cookpool-guided GC-6, design §3.5): the size switch, In
 * all · Hands on · Waiting, every step's range at that size with its rule,
 * a bar and Meanwhile under a hands-off step, then Start step by step. It
 * is the recipe's own static shell (`/recipes/_/plan`, the `[recipeId]`
 * layout's), and.
 */
export default function RecipePlanPage() {
  return <PlanScreen />;
}
