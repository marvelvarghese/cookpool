"use client";

import * as React from "react";
import Link from "./link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useMyDishes } from "./cooks-data";
import { PROFILE_DISH_DAYS, cookCount, cooksAWeek, cooksAWeekText } from "./cooks";
import { useMyRecipes } from "./recipes-data";

/**
 * Your cooking (cookpool-masala TM-16, the canvas's You card): dishes cooked and
 * recipes kept, over eight bars of cooks a week (this week in the accent), the
 * whole card opening Your cooks (Recipes | Cooks, /you/cooks).
 */
export function YouCookingCard({ meId }: { meId: string | null }) {
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const recipes = useMyRecipes();
  const [now] = React.useState(() => new Date());
  const weeks = cooksAWeek(dishes.dishes, meId, now);
  const top = Math.max(1, ...weeks);
  const cooked = cookCount(dishes.dishes, meId);
  return (
    <Link
      href="/you/cooks"
      aria-label={`Your cooking: ${cooked} dishes, ${recipes.data?.length ?? 0} recipes, ${cooksAWeekText(weeks)}`}
      className="flex flex-col gap-3.5 rounded-[24px] bg-card p-4 shadow-cp-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="grid grid-cols-2 text-center">
        <div>
          <p className="text-[22px] font-medium tabular-nums">{cooked}</p>
          <p className="text-xs text-muted-foreground">dishes cooked</p>
        </div>
        <div className="shadow-[inset_1px_0_0_hsl(var(--cp-line))]">
          <p className="text-[22px] font-medium tabular-nums">{recipes.data?.length ?? "–"}</p>
          <p className="text-xs text-muted-foreground">recipes</p>
        </div>
      </div>
      <div aria-hidden className="flex h-12 items-end gap-1.5">
        {weeks.map((n, i) => (
          <span key={i} className={cn("flex-1 rounded-md", i === weeks.length - 1 ? "bg-primary" : "bg-cp-accent-tint")} style={{ height: `${Math.max(8, (n / top) * 100)}%` }} />
        ))}
      </div>
      <p className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
        <span>Cooks a week · last 8</span>
        <span className="flex items-center gap-1 text-foreground">
          {weeks[weeks.length - 1] ?? 0} this week <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </p>
    </Link>
  );
}
