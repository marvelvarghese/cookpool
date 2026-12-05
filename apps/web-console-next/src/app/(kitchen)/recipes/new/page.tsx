"use client";

import { NewRecipe } from "@/components/kitchen/recipe-photo-ui";

/**
 * New recipe (cookpool-recipes RC-5, design §3.5): name, serves, minutes,
 * ingredients with one main, steps, then Save, which opens it.. Recipe from a photo
 * (cookpool-ai AI-9) starts here too, when AI is on (`?photo=1` opens it).
 */
export default function NewRecipePage() {
  return <NewRecipe />;
}
