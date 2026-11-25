"use client";

import * as React from "react";
import Link from "./link";
import { CanvasPanel } from "@/components/canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { defaultCookNowFilter, myRecipeCards, type CookNowFilter } from "./cook-hub";
import { cookListRows } from "./kitchen-sheets";
import { BLANK_SESSION_HREF } from "./recipes";
import { useCookNow, useMyRecipes } from "./recipes-data";

/**
 * What can I cook? (cookpool-canvas CV-6, exactly the Main board's cook
 * list): Kitchen's cook strip opens it as the tall kitchen sheet. The
 * segmented Can make · n | Missing 1 · n, each recipe's row with Start (or
 * "+ yogurt", which puts the missing thing on To buy), MY RECIPES across,
 * and Cook something new. /cook keeps Explore, From a photo and Community.
 */
export function CookListSheet({ open, onClose, onNeed }: { open: boolean; onClose: () => void; onNeed: (name: string) => void }) {
  const cookNow = useCookNow({ enabled: open });
  const recipes = useMyRecipes({ enabled: open });
  const [now] = React.useState(() => new Date());
  const entries = cookNow.data ?? [];
  const [picked, setFilter] = React.useState<CookNowFilter | null>(null);
  const filter = picked ?? defaultCookNowFilter(entries);
  const can = cookListRows(entries, "can").length;
  const miss = cookListRows(entries, "one").length;
  const rows = cookListRows(entries, filter);
  const mine = recipes.data ? myRecipeCards(recipes.data, new Map(), now) : [];

  return (
    <CanvasPanel open={open} onClose={onClose} title="What can I cook?" height="86%">
      <div className="flex flex-col gap-3.5">
        <div role="radiogroup" aria-label="Cook now" className="relative grid h-[42px] grid-cols-2 rounded-[14px] bg-[hsl(var(--cp-line))] p-1">
          <span aria-hidden="true" className="cv-seg-pill absolute left-1 top-1 h-[34px] w-[calc(50%-4px)] rounded-[11px] bg-card" style={{ transform: filter === "one" ? "translateX(100%)" : "none" }} />
          <button type="button" role="radio" aria-checked={filter === "can"} onClick={() => setFilter("can")} className="cv-num relative text-sm font-extrabold">
            Can make · {can}
          </button>
          <button type="button" role="radio" aria-checked={filter === "one"} onClick={() => setFilter("one")} className="cv-num relative text-sm font-extrabold">
            Missing 1 · {miss}
          </button>
        </div>

        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-[20px] bg-card p-2.5">
              <FoodIcon name={foodIconFor(r.name)} size={34} tile={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-extrabold">{r.name}</p>
                <p className={`cv-num truncate text-xs font-bold ${r.tone === "get" ? "text-cp-accent-text" : "text-cp-owe"}`}>{r.note}</p>
              </div>
              {r.missing ? (
                <button type="button" onClick={() => onNeed(r.missing!)} className="cv-press h-[38px] shrink-0 whitespace-nowrap rounded-[13px] bg-cp-accent-tint px-3.5 text-[13px] font-extrabold text-primary">
                  {r.btn}
                </button>
              ) : (
                <Link href={r.startHref} className="cv-press flex h-[38px] shrink-0 items-center whitespace-nowrap rounded-[13px] bg-primary px-3.5 text-[13px] font-extrabold text-primary-foreground">
                  {r.btn}
                </Link>
              )}
            </li>
          ))}
          {cookNow.data && rows.length === 0 ? <li className="p-4 text-center text-sm font-semibold text-muted-foreground">Nothing here yet</li> : null}
        </ul>

        {mine.length > 0 ? (
          <>
            <h3 className="text-[13px] font-extrabold text-muted-foreground">MY RECIPES</h3>
            <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5">
              {mine.map((m) => (
                <Link key={m.id} href={m.startHref} className="cv-press flex-[0_0_110px] rounded-[20px] bg-card p-2.5 text-left">
                  <span className="flex h-14 items-center justify-center rounded-[14px] bg-cp-accent-tint">
                    <FoodIcon name={foodIconFor(m.name)} size={34} />
                  </span>
                  <span className="mt-1.5 block truncate text-[13px] font-extrabold">{m.name}</span>
                  <span className="block truncate text-[11px] font-semibold text-muted-foreground">{m.meta[m.meta.length - 1]}</span>
                </Link>
              ))}
            </div>
          </>
        ) : null}

        <Link href={BLANK_SESSION_HREF} className="cv-press flex h-[52px] items-center justify-center rounded-[18px] bg-primary text-[15px] font-extrabold text-primary-foreground">
          Cook something new
        </Link>
      </div>
    </CanvasPanel>
  );
}
