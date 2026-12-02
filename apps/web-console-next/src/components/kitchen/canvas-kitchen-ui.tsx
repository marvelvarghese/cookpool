"use client";

/**
 * Kitchen's own pieces (TSK-6): matches Home's Tamarind header pixel-for-pixel,
 * using Lucide icons and calm tactile 3D controls.
 */
import * as React from "react";
import { ChevronDown, Home, Search, ShoppingBasket, Sparkles, X } from "lucide-react";
import { CanvasRadioRows, CanvasSheet } from "@/components/canvas/kit";
import { PILL_BTN } from "./sw-ui";
import type { Pantry, StaplesResponse } from "@saas/contracts/kitchen";
import { FoodIcon } from "./food-icon-ui";
import { groupIconFor } from "./food-icons";
import { pantryKey } from "./pantry";
import { ALL_VIEW, kitchenTitle, stapleKey } from "./kitchen-staples";
import { kitchenSub } from "./canvas-home-ui";

/** The names under the title: "All pantries", "Mine", or the group's. */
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

/** Unified Kitchen header matching HomeKitchenSwitch pixel-for-pixel with calm 3D To buy pill. */
export function KitchenHeader({ view, pantries, staples, buyCount, onPick, onBuy }: {
  view: string;
  pantries: readonly Pantry[] | null;
  staples: StaplesResponse | null | undefined;
  buyCount: number;
  onPick: (key: string) => void;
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
      className="sticky top-0 z-20 -mx-[var(--cp-gutter,16px)] flex items-center justify-between gap-2 border-b border-[var(--sw-line)] bg-[var(--sw-bg)] px-4 py-3 md:-mt-4"
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-[8px] text-left transition-opacity hover:opacity-90"
      >
        <span
          aria-hidden
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-[var(--sw-line)] bg-[var(--sw-tint)] text-[var(--sw-link)]"
        >
          <Home className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1 truncate text-[18px] font-semibold leading-tight text-[var(--sw-fg)]">
            <span className="truncate">{title}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--sw-muted)]" strokeWidth={2.2} aria-hidden />
          </span>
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
        <ShoppingBasket className="h-4 w-4 text-[var(--sw-link)]" strokeWidth={2} aria-hidden />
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

/** Calm Tamarind-bordered search bar with Lucide Search, Clear, and AI Sparkles toggle. */
export function KitchenSearch({ inputRef, value, onChange, onClear, say, onKeyDown, busy }: {
  inputRef: React.Ref<HTMLInputElement>;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  say: { shows: boolean; on: boolean; toggle: () => void };
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  busy?: boolean;
}) {
  const label = say.on ? "Say what you used" : "Find in the kitchen";
  return (
    <label
      data-kitchen="search"
      className={`flex h-10 items-center gap-2 rounded-[8px] border border-[var(--sw-line)] pl-3 pr-1.5 shadow-[inset_0_1px_2px_rgba(43,29,20,0.04)] transition-colors focus-within:border-[var(--sw-teal)] ${say.on ? "bg-[var(--sw-tint)]" : "bg-[var(--sw-bg-2)] focus-within:bg-[var(--sw-bg)]"}`}
    >
      <Search className="h-4 w-4 shrink-0 text-[var(--sw-muted)]" strokeWidth={2} aria-hidden />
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
        <button type="button" aria-label="Clear" onClick={onClear} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--sw-bg)] text-[var(--sw-muted)] hover:text-[var(--sw-fg)]">
          <X className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden />
        </button>
      ) : null}
      {say.shows ? (
        <button
          type="button"
          aria-pressed={say.on}
          aria-label="Say what you used"
          onClick={say.toggle}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${say.on ? "bg-[var(--sw-teal)] text-white" : "text-[var(--sw-link)] hover:bg-[var(--sw-tint)]"}`}
        >
          <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      ) : null}
    </label>
  );
}
