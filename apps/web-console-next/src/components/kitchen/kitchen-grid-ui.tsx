"use client";

import * as React from "react";
import Link from "./link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import type { PantryRow } from "./pantry-list";

/** The focus ring every control here wears (as new-home-parts-ui's RING; kept local so the grid loads light). */
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Kitchen's grid (cookpool-masala TM-5, the canvas's Kitchen): three across, each
 * item a white tile with its food icon, its name and what is left. A dot marks
 * what to use first; a picked tile has a ring and its amount on a chip at its foot.
 * Tapping a tile it can log picks it (TM-6 opens the amount sheet from here);
 * a tile it can't log opens the item.
 */
export interface GridTile {
  row: PantryRow;
  /** Use it first: past or near its date, or nearly gone. */
  low: boolean;
  /** The picked amount ("2 cup"), or null when not picked. */
  chip: string | null;
  /** It can be picked; else the tile opens the item. */
  pickable: boolean;
}

export function KitchenGrid({ tiles, onPick }: { tiles: readonly GridTile[]; onPick: (row: PantryRow) => void }) {
  return (
    <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4" aria-label="Items">
      {tiles.map((t) => (
        <li key={t.row.id} data-row-id={t.row.id} className="min-w-0">
          <TileBody tile={t} onPick={onPick} />
        </li>
      ))}
    </ul>
  );
}

function TileBody({ tile, onPick }: { tile: GridTile; onPick: (row: PantryRow) => void }) {
  const { row, low, chip } = tile;
  const face = (
    <>
      <span
        className={cn(
          "relative flex aspect-square w-full max-w-[104px] items-center justify-center rounded-[26px] bg-cp-card transition-shadow duration-300",
          chip ? "shadow-[0_0_0_3px_hsl(var(--primary))]" : "shadow-cp-card",
        )}
      >
        <FoodIcon name={foodIconFor(row.name)} size={52} />
        {low ? <span aria-hidden data-low="" className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-cp-owe ring-2 ring-cp-card" /> : null}
        {chip ? (
          <span
            data-pick-chip=""
            className="absolute -bottom-2.5 left-1/2 flex h-6 -translate-x-1/2 items-center whitespace-nowrap rounded-full bg-primary px-2.5 text-[11px] font-bold tabular-nums text-primary-foreground ring-[3px] ring-background motion-safe:animate-[cp-bump_.4s_cubic-bezier(.3,1.5,.5,1)]"
          >
            {chip}
          </span>
        ) : null}
      </span>
      <span className={cn("mt-3.5 block w-full truncate text-center text-[13px] font-bold", row.struck && "line-through")}>{row.name}</span>
      <span className={cn("block w-full truncate text-center text-xs font-semibold tabular-nums", low ? "text-cp-owe" : "text-muted-foreground")}>{row.levelText}</span>
    </>
  );
  const cls = cn("flex w-full flex-col items-center rounded-[26px] active:scale-[.96] motion-safe:transition-transform", RING);
  if (tile.pickable) {
    return (
      <button
        type="button"
        aria-pressed={!!chip}
        aria-label={`${row.name}, ${row.levelText}${chip ? `, picked ${chip}` : ""}`}
        onClick={() => onPick(row)}
        className={cls}
      >
        {face}
      </button>
    );
  }
  return (
    <Link href={row.href} className={cls} aria-label={`${row.name}, ${row.levelText}`}>
      {face}
    </Link>
  );
}

/** "You can make N dishes": one strip into cooking (TM-7: it opens the cook list sheet; without `onOpen`, Cook). */
export function CookStrip({ can, onOpen }: { can: number | null; onOpen?: () => void }) {
  const words = can === null ? "What can I cook?" : can === 0 ? "Nothing to cook yet" : `You can make ${can} ${can === 1 ? "dish" : "dishes"}`;
  const cls = cn("flex h-[72px] w-full items-center gap-3 rounded-[22px] bg-cp-card px-3.5 text-left shadow-cp-card", RING);
  const body = (
    <>
      <FoodIcon name="pot" size={32} tile={48} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{words}</span>
        <span className="block text-xs font-semibold text-muted-foreground">From what&apos;s in your kitchen</span>
      </span>
      <ChevronRight className="h-[18px] w-[18px] text-muted-foreground" aria-hidden />
    </>
  );
  return onOpen ? (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={cls}>
      {body}
    </button>
  ) : (
    <Link href="/cook" className={cls}>
      {body}
    </Link>
  );
}
