"use client";

import * as React from "react";
import Link from "./link";
import { ChevronRight, Flame } from "lucide-react";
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
 *
 * cookpool-canvas CV-5: exactly the Main board's tile — white, radius 26, no
 * shadow until picked (a 3px primary ring), the red dot ringed white, the name
 * 13/800, what is left 12/700 (red when low), and on All the pantry 11/600.
 */
export interface GridTile {
  row: PantryRow;
  /** Use it first: past or near its date, or nearly gone. */
  low: boolean;
  /** The picked amount ("2 cup"), or null when not picked. */
  chip: string | null;
  /** It can be picked; else the tile opens the item. */
  pickable: boolean;
  /** Which pantry it is in ("Flat 4B", "Mine"), shown under the amount on All; null otherwise. */
  from?: string | null;
}

export function KitchenGrid({ tiles, onPick }: { tiles: readonly GridTile[]; onPick: (row: PantryRow, el?: Element) => void }) {
  return (
    <ul className="cv-rise grid grid-cols-3 gap-x-2 gap-y-2.5" aria-label="Items">
      {tiles.map((t) => (
        <li key={t.row.id} data-row-id={t.row.id} className="min-w-0">
          <TileBody tile={t} onPick={onPick} />
        </li>
      ))}
    </ul>
  );
}

function TileBody({ tile, onPick }: { tile: GridTile; onPick: (row: PantryRow, el?: Element) => void }) {
  const { row, low, chip, from } = tile;
  const face = (
    <>
      <span
        className={cn(
          "relative flex aspect-square w-full max-w-[84px] items-center justify-center rounded-[10px] border transition-[transform,background-color,box-shadow,border-color] duration-150 group-active:translate-y-[1.5px]",
          chip
            ? "border-[var(--sw-teal)] bg-[var(--sw-tint)] ring-2 ring-[var(--sw-teal)]"
            : "border-[var(--sw-line)] bg-[var(--sw-bg)] bg-[image:var(--sw-btn-grey)] shadow-[var(--sw-tile-shadow)] group-hover:brightness-[1.02] group-active:shadow-[var(--sw-btn-shadow-grey-active)]",
        )}
      >
        <FoodIcon name={foodIconFor(row.name)} size={38} />
        {low ? <span aria-hidden data-low="" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--sw-neg)] ring-2 ring-[var(--sw-bg)]" /> : null}
        {chip ? (
          <span
            data-pick-chip=""
            className="absolute -bottom-2 left-1/2 flex h-5 -translate-x-1/2 items-center whitespace-nowrap rounded-full bg-[var(--sw-teal)] px-2 text-[11px] font-semibold tabular-nums text-white ring-2 ring-[var(--sw-bg)]"
          >
            {chip}
          </span>
        ) : null}
      </span>
      <span className={cn("mt-2 block w-full truncate text-center text-[13px] font-semibold leading-tight text-[var(--sw-fg)]", row.struck && "line-through")}>{row.name}</span>
      <span className={cn("block w-full truncate text-center text-[12px] leading-tight tabular-nums", low ? "font-semibold text-[var(--sw-neg)]" : "text-[var(--sw-muted)]")}>{row.levelText}</span>
      {from ? <span className="block w-full truncate text-center text-[11px] text-[var(--sw-muted)]">{from}</span> : null}
    </>
  );
  const cls = cn("group flex w-full flex-col items-center rounded-[10px]", RING);
  if (tile.pickable) {
    return (
      <button
        type="button"
        aria-pressed={!!chip}
        aria-label={`${row.name}, ${row.levelText}${from ? `, ${from}` : ""}${chip ? `, picked ${chip}` : ""}`}
        onClick={(e) => onPick(row, e.currentTarget)}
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

/** "You can make N dishes": one strip into cooking (TM-7: it opens the cook list sheet; without `onOpen`, Cook). CV-5: the board's 72px strip, the pot on its tint, 16/800 over 12/600. */
export function CookStrip({ can, onOpen }: { can: number | null; onOpen?: () => void }) {
  const words = can === null ? "What can I cook?" : can === 0 ? "Nothing to cook yet" : `You can make ${can} ${can === 1 ? "dish" : "dishes"}`;
  const cls = cn(
    "flex min-h-[54px] w-full items-center gap-3 rounded-[10px] border border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-3.5 py-2.5 text-left shadow-[var(--sw-tile-shadow)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[var(--sw-tint)]/55 active:translate-y-[1px] active:shadow-[var(--sw-btn-shadow-grey-active)]",
    RING,
  );
  const body = (
    <>
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-[var(--sw-line)] bg-[var(--sw-note-bg)] text-[var(--sw-note-fg)]">
        <Flame className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight tabular-nums text-[var(--sw-fg)]">{words}</span>
        <span className="block text-[13px] text-[var(--sw-muted)]">From what&apos;s on your shelves</span>
      </span>
      <ChevronRight className="h-4 w-4 text-[var(--sw-muted)]" strokeWidth={2.2} aria-hidden />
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
