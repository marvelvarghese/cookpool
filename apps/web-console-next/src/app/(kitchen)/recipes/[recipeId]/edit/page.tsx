"use client";

import { EditRecipeScreen } from "@/components/kitchen/recipe-form-ui";

/**
 * Edit a recipe (cookpool-recipes RC-5): its owner's alone — the same form
 * as New recipe, plus Delete with Undo. Copies of it never change..
 */
export default function EditRecipePage() {
  return <EditRecipeScreen />;
}
