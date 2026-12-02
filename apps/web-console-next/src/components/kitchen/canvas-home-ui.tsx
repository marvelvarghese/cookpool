"use client";

/**
 * cookpool-canvas CV-4: Home's own pieces, exactly the Main board's Home, on
 * the canvas kit. Top to bottom the board draws: the kitchen switcher
 * ("Flat 4B ▾ · 4 people cooking") with your avatar, one search, four round
 * food actions, Cook tonight as a tall white card with its dish floating in
 * the corner, Up for grabs, and Needs you as one white card per row.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "./link";
import { CanvasRadioRows, CanvasSheet } from "@/components/canvas/kit";
import { PatternAvatar } from "./sw-ui";
import { FoodIcon } from "./food-icon-ui";
import { FOOD_TINT_VAR, foodIconFor, type FoodIconName, FOOD_ICONS } from "./food-icons";
import { usePantries } from "./pantry-data";
import { useStaples } from "./kitchen-staples-data";
import { ALL_VIEW, kitchenTitle, parseView, stapleKey } from "./kitchen-staples";
import { pantryKey } from "./pantry";
import { useKitchenView } from "./kitchen-view";
import { useCookNow, usePrefetchRecipe } from "./recipes-data";
import { recipeHref } from "./recipes";
import { pressIn } from "./prefetch";
import { cookNowTag } from "./new-home-look";
import { homeQuickActions, type HomeActionKey } from "./home-actions";
import { useReceiptScanShows } from "./receipt-data";

/** "4 people cooking" under a group kitchen; "n kitchens" on All. */
export function kitchenSub(view: string, kitchens: number, people: number): string {
  if (view === ALL_VIEW) return `${kitchens} ${kitchens === 1 ? "kitchen" : "kitchens"}`;
  if (people > 0) return `${people} ${people === 1 ? "person" : "people"} cooking`;
  return "Just you";
}

/** The board's header: the kitchen switcher (a sheet of your kitchens) and your avatar, ink round. */
export function HomeKitchenSwitch({ initials }: { initials: string }) {
  const pantries = usePantries();
  const staples = useStaples();
  const [raw, setView] = useKitchenView();
  const [open, setOpen] = React.useState(false);
  const list = pantries.data ?? null;
  const view = parseView(raw, list);
  const title = kitchenTitle(view, list);
  const people = staples.data?.pantries.find((p) => stapleKey(p.owner) === view)?.splitAmong.length ?? 0;
  const options = [
    { value: ALL_VIEW, label: "All kitchens" },
    ...(list ?? []).map((p) => ({ value: pantryKey(p), label: kitchenTitle(pantryKey(p), list) })),
  ];
  return (
    <header
      data-home="switch"
      data-vt-keep="kitchen-header"
      className="sticky top-0 z-20 -mx-[var(--cp-gutter,16px)] flex items-center justify-between border-b border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-4 py-2.5 md:-mt-4"
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex min-h-10 min-w-0 items-center gap-2.5 text-left"
      >
        <FoodIcon name="house" size={20} tile={34} />
        <span className="min-w-0">
          <span className="block truncate text-[18px] font-semibold leading-tight text-[var(--sw-fg)]">{title} ▾</span>
          <span className="block truncate text-[12px] text-[var(--sw-muted)]">{kitchenSub(view, list?.length ?? 0, people)}</span>
        </span>
      </button>
      <Link href="/you" aria-label="You" className="shrink-0 md:hidden">
        <PatternAvatar seed={initials || "me"} initial={initials || "?"} me size={36} />
      </Link>
      <CanvasSheet open={open} onClose={() => setOpen(false)} title="Cook from">
        <CanvasRadioRows label="Kitchen" options={options} value={view} onChange={(v) => { setView(v); setOpen(false); }} />
      </CanvasSheet>
    </header>
  );
}

/** SplitEco pill search bar: Enter searches the Kitchen. */
export function HomeSearch() {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  return (
    <form
      role="search"
      data-home="search"
      onSubmit={(e) => {
        e.preventDefault();
        const t = q.trim();
        router.push(t ? `/pantry?q=${encodeURIComponent(t)}` : "/pantry");
      }}
      className="flex h-10 items-center gap-2 rounded-full bg-[var(--sw-bg-3)] px-3.5 focus-within:ring-2 focus-within:ring-[var(--sw-teal)]"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--sw-muted)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes, groceries, people" aria-label="Search" className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--sw-fg)] outline-none placeholder:text-[var(--sw-muted)]" />
    </form>
  );
}

/** Each action's food and its tint. */
const ACTION_FOOD: Record<HomeActionKey, FoodIconName> = { scan: "receipt", cook: "pot", groceries: "basket" };
const ACTION_TINT: Record<HomeActionKey, string> = { scan: FOOD_TINT_VAR.t1, cook: FOOD_TINT_VAR.t2, groceries: FOOD_TINT_VAR.get };

/** SplitEco-style compact bordered quick action tiles. */
export function HomeQuickActions() {
  const actions = homeQuickActions(useReceiptScanShows());
  return (
    <nav aria-label="Quick actions" data-home="actions" className={actions.length === 4 ? "grid grid-cols-4 gap-2" : "grid grid-cols-3 gap-2"}>
      {actions.map((a) => (
        <Link
          key={a.key}
          href={a.href}
          className="flex flex-col items-center gap-1.5 rounded-[6px] border border-[var(--sw-line)] bg-[var(--sw-bg)] px-2 py-2.5 text-[13px] font-semibold text-[var(--sw-fg)] transition-colors hover:bg-[var(--sw-bg-2)]"
        >
          <span className="grid h-9 w-9 place-items-center rounded-[6px]" style={{ background: ACTION_TINT[a.key] }}>
            <FoodIcon name={ACTION_FOOD[a.key]} size={22} />
          </span>
          <span className="max-w-full truncate">{a.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Cook tonight: crisp SplitEco banner row. */
export function HomeCookTonight() {
  const cookNow = useCookNow();
  const prefetch = usePrefetchRecipe();
  const first = cookNow.data?.[0];
  if (!first) return null;
  const tag = cookNowTag(first);
  const icon = foodIconFor(first.recipe.name);
  return (
    <Link
      {...pressIn(() => prefetch(first.recipe.id))}
      href={recipeHref(first.recipe.id)}
      data-home="cook-tonight"
      className="relative flex items-center justify-between gap-3 overflow-hidden rounded-[6px] border border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-4 py-3 text-left text-[var(--sw-fg)] transition-colors hover:bg-[var(--sw-tint)]/60"
    >
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--sw-link)]">COOK TONIGHT</span>
        <span className="mt-0.5 block truncate text-[17px] font-semibold leading-snug">{first.recipe.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[var(--sw-muted)]">{tag.text}</span>
      </div>
      <span aria-hidden="true" className="shrink-0 opacity-90">
        <svg width="52" height="52" viewBox="0 0 24 24">{FOOD_ICONS[icon].shapes.map((s, i) => <path key={i} d={s.d} fill={s.f} />)}</svg>
      </span>
    </Link>
  );
}
