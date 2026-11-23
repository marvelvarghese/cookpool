"use client";

import * as React from "react";
import Link from "./link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { useMyDishes } from "./cooks-data";
import { HOME_DISH_DAYS } from "./cooks";
import { dishHref, servingOf, servingText } from "./dish";
import { memberLabel, type MemberNames } from "./members";

/**
 * Up for grabs (cookpool-masala TM-9): the open dishes in your groups, one row
 * each — its icon, its name, who cooked it and what is left in the dish's own
 * measure ("Meera · 3½ bowls left"), or what you had. A row opens the dish, where
 * you say how much you had. A vertical list (the owner: a strip was hard to use);
 * nothing shows when nothing is open.
 */
export function UpForGrabs({ meId, names, className }: { meId: string | null; names: MemberNames; className?: string }) {
  const dishes = useMyDishes(HOME_DISH_DAYS);
  const open = dishes.dishes.filter((d) => d.orgId && d.state === "open" && (d.unclaimedHalf > 0 || d.myClaimHalf > 0));
  if (open.length === 0) return null;
  return (
    <section aria-labelledby="up-for-grabs" className={cn("space-y-2", className)}>
      <h2 id="up-for-grabs" className="px-1 text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
        Up for grabs · {open.length}
      </h2>
      <ul className="divide-y divide-cp-line rounded-[22px] bg-card px-3 shadow-cp-card">
        {open.map((d) => {
          const s = servingOf(d);
          const mine = d.myClaimHalf > 0;
          const sub = mine ? `You had ${servingText(d.myClaimHalf, s)}` : `${d.cook === meId ? "Yours" : memberLabel(d.cook, meId, names)} · ${servingText(d.unclaimedHalf, s)} left`;
          return (
            <li key={d.id}>
              <Link href={dishHref(d.id)} className="flex min-h-[68px] items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <FoodIcon name={foodIconFor(d.name)} size={30} tile={46} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{d.name}</span>
                  <span className={cn("block truncate text-xs font-semibold tabular-nums", mine ? "text-cp-owed" : "text-muted-foreground")}>{sub}</span>
                </span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
