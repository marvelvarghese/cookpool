"use client";

/**
 * cookpool-canvas CV-5: Kitchen's own pieces, exactly the Main board's
 * Kitchen, on the canvas kit. Top to bottom the board draws: "Kitchen" (26,
 * 800) over "<pantry> ▾", which opens the Cook from sheet, with the basket
 * and its count (CV-6: it opens the To buy sheet); one search (52px, radius 18); the cook strip; Up for grabs;
 * then the three-across tiles. The kept choice is `useKitchenView`, the one
 * Home's switcher keeps too.
 */
import * as React from "react";
import { CanvasRadioRows, CanvasSheet } from "@/components/canvas/kit";
import { PILL_BTN } from "./sw-ui";
import type { Pantry, StaplesResponse } from "@saas/contracts/kitchen";
import { FoodIcon } from "./food-icon-ui";
import { groupIconFor } from "./food-icons";
import { pantryKey } from "./pantry";
import { ALL_VIEW, kitchenTitle, stapleKey } from "./kitchen-staples";
import { kitchenSub } from "./canvas-home-ui";

/** The board's names under the title: "All pantries", "Mine", or the group's. */
export function cookFromName(view: string, pantries: readonly Pantry[] | null | undefined): string {
  if (view === ALL_VIEW) return "All pantries";
  const p = pantries?.find((x) => pantryKey(x) === view);
  if (!p) return "All pantries";
  return p.kind === "personal" ? "Mine" : kitchenTitle(view, pantries);
}

/** The Cook from sheet's rows: All pantries, then each pantry with who it is shared by. */
export function cookFromOptions(pantries: readonly Pantry[], staples: StaplesResponse | null | undefined) {
  const people = (key: string) => staples?.pantries.find((p) => stapleKey(p.owner) === key)?.splitAmong.length ?? 0;
  return [
    { value: ALL_VIEW, label: "All pantries", caption: "Everything you can cook from", icon: "basket" as const },
    ...pantries.map((p) => {
      const key = pantryKey(p);
      if (p.kind === "personal") return { value: key, label: "Mine", caption: "Only you", icon: "pot" as const };
      const n = people(key);
      return { value: key, label: kitchenTitle(key, pantries), caption: n > 0 ? `${n} ${n === 1 ? "person" : "people"}` : "A group", icon: groupIconFor(p.name) };
    }),
  ];
}

/** The unified header (SF-2): matches Home's kitchen switcher pixel-for-pixel so Home ↔ Kitchen has zero translation, with the basket (To buy) on the right. */
export function KitchenHeader({ view, pantries, staples, buyCount, onPick, onBuy }: {
  view: string;
  pantries: readonly Pantry[] | null;
  staples: StaplesResponse | null | undefined;
  buyCount: number;
  onPick: (key: string) => void;
  /** CV-6: the basket opens the To buy sheet. */
  onBuy: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const title = kitchenTitle(view, pantries);
  const people = staples?.pantries.find((p) => stapleKey(p.owner) === view)?.splitAmong.length ?? 0;
  const options = cookFromOptions(pantries ?? [], staples).map((o) => ({ value: o.value, label: o.label, caption: o.caption, leading: <FoodIcon name={o.icon} size={26} tile={42} /> }));
  return (
    <header
      data-kitchen="header"
      data-vt-keep="kitchen-header"
      className="sticky top-0 z-20 -mx-[var(--cp-gutter,16px)] flex items-center justify-between gap-2 border-b border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-4 py-2.5 md:-mt-4"
    >
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="flex min-h-10 min-w-0 items-center gap-2.5 text-left">
        <FoodIcon name="house" size={20} tile={34} />
        <span className="min-w-0">
          <span className="block truncate text-[18px] font-semibold leading-tight text-[var(--sw-fg)]">{title} ▾</span>
          <span className="block truncate text-[12px] text-[var(--sw-muted)]">{kitchenSub(view, pantries?.length ?? 0, people)}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onBuy}
        aria-haspopup="dialog"
        aria-label={buyCount > 0 ? `To buy, ${buyCount}` : "To buy"}
        className={`${PILL_BTN} relative`}
      >
        <FoodIcon name="basket" size={18} />
        <span>To buy</span>
        {buyCount > 0 ? (
          <span aria-hidden className="cv-num flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--sw-neg)] px-1 text-[11px] font-semibold text-white">
            {buyCount}
          </span>
        ) : null}
      </button>
      <CanvasSheet open={open} onClose={() => setOpen(false)} title="Cook from">
        <CanvasRadioRows label="Cook from" options={options} value={view} onChange={(v) => { setOpen(false); onPick(v); }} />
        <p className="mt-2 text-center text-[13px] text-[var(--sw-muted)]">Cook with items from any of them — each one is charged to its own pantry.</p>
      </CanvasSheet>
    </header>
  );
}

/** SplitEco pill search bar with clear and optional AI toggle. */
export function KitchenSearch({ inputRef, value, onChange, onClear, say, onKeyDown, busy }: {
  inputRef: React.Ref<HTMLInputElement>;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  /** Say what you used: the ✦ toggle, when it shows. */
  say: { shows: boolean; on: boolean; toggle: () => void };
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  busy?: boolean;
}) {
  const label = say.on ? "Say what you used" : "Find in the kitchen";
  return (
    <label data-kitchen="search" className={`flex h-10 items-center gap-2 rounded-full pl-3.5 pr-1.5 focus-within:ring-2 focus-within:ring-[var(--sw-teal)] ${say.on ? "bg-[var(--sw-tint)]" : "bg-[var(--sw-bg-3)]"}`}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-[var(--sw-muted)]"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <input
        id="kitchen-field"
        ref={inputRef}
        type={say.on ? "text" : "search"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={label}
        aria-label={label}
        aria-busy={busy || undefined}
        autoComplete="off"
        enterKeyHint={say.on ? "go" : "search"}
        className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-[var(--sw-fg)] outline-none placeholder:text-[var(--sw-muted)] [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button type="button" aria-label="Clear" onClick={onClear} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--sw-bg)]">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="text-[var(--sw-muted)]"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      ) : null}
      {say.shows ? (
        <button type="button" aria-pressed={say.on} aria-label="Say what you used" onClick={say.toggle} className={`cv-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${say.on ? "bg-primary text-primary-foreground" : "text-cp-accent-text"}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill={say.on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
          </svg>
        </button>
      ) : null}
    </label>
  );
}
