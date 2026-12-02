"use client";

/**
 * Home's own pieces (TSK-6): unified Tamarind + SplitEco aesthetic using Lucide
 * icons, calm 3D tactile tiles, and palette-harmonized headers and cards.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Flame,
  Home,
  ReceiptText,
  Search,
  ShoppingBasket,
  type LucideIcon,
} from "lucide-react";
import Link from "./link";
import { CanvasRadioRows, CanvasSheet } from "@/components/canvas/kit";
import { PatternAvatar, ROUND_BTN } from "./sw-ui";
import { usePantries } from "./pantry-data";
import { useStaples } from "./kitchen-staples-data";
import { useInbox } from "./inbox-data";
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

/** Unified Home header: Tamarind-tinted Lucide Home badge, kitchen switcher, and calm 3D actions. */
export function HomeKitchenSwitch({ initials }: { initials: string }) {
  const pantries = usePantries();
  const staples = useStaples();
  const inbox = useInbox();
  const [raw, setView] = useKitchenView();
  const [open, setOpen] = React.useState(false);
  const list = pantries.data ?? null;
  const view = parseView(raw, list);
  const title = kitchenTitle(view, list);
  const people = staples.data?.pantries.find((p) => stapleKey(p.owner) === view)?.splitAmong.length ?? 0;
  const unreadCount = (inbox.data?.items.length ?? 0) + (inbox.data?.asks?.length ?? 0);
  const options = [
    { value: ALL_VIEW, label: "All kitchens" },
    ...(list ?? []).map((p) => ({ value: pantryKey(p), label: kitchenTitle(pantryKey(p), list) })),
  ];
  return (
    <header
      data-home="switch"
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
          <span className="block truncate text-[12px] text-[var(--sw-muted)]">{kitchenSub(view, list?.length ?? 0, people)}</span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/you/notifications"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
          className={`${ROUND_BTN} relative`}
        >
          <Bell className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
          {unreadCount > 0 ? (
            <span
              aria-hidden
              className="cv-num absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--sw-bg)] bg-[var(--sw-neg)] px-1 text-[11px] font-semibold leading-none text-white"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </Link>
        <Link href="/you" aria-label="You" className="shrink-0 md:hidden">
          <PatternAvatar seed={initials || "me"} initial={initials || "?"} me size={36} />
        </Link>
      </div>
      <CanvasSheet open={open} onClose={() => setOpen(false)} title="Cook from">
        <CanvasRadioRows label="Kitchen" options={options} value={view} onChange={(v) => { setView(v); setOpen(false); }} />
      </CanvasSheet>
    </header>
  );
}

/** Calm Tamarind-bordered search bar with Lucide Search icon. */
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
      className="flex h-10 items-center gap-2 rounded-[8px] border border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-3 shadow-[inset_0_1px_2px_rgba(43,29,20,0.04)] transition-colors focus-within:border-[var(--sw-teal)] focus-within:bg-[var(--sw-bg)]"
    >
      <Search className="h-4 w-4 shrink-0 text-[var(--sw-muted)]" strokeWidth={2} aria-hidden />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search dishes, groceries, people"
        aria-label="Search"
        className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--sw-fg)] outline-none placeholder:text-[var(--sw-muted)]"
      />
    </form>
  );
}

const ACTION_ICON: Record<HomeActionKey, { icon: LucideIcon; tone: string }> = {
  scan: { icon: ReceiptText, tone: "bg-[var(--sw-tint)] text-[var(--sw-link)]" },
  cook: { icon: Flame, tone: "bg-[var(--sw-note-bg)] text-[var(--sw-note-fg)]" },
  groceries: { icon: ShoppingBasket, tone: "bg-[var(--sw-ok-bg)] text-[var(--sw-ok-fg)]" },
};

/** Calm 3D tactile quick action tiles using Lucide icons in Tamarind semantic tints. */
export function HomeQuickActions() {
  const actions = homeQuickActions(useReceiptScanShows());
  return (
    <nav aria-label="Quick actions" data-home="actions" className={actions.length === 4 ? "grid grid-cols-4 gap-2.5" : "grid grid-cols-3 gap-2.5"}>
      {actions.map((a) => {
        const meta = ACTION_ICON[a.key];
        const Icon = meta.icon;
        return (
          <Link
            key={a.key}
            href={a.href}
            className="flex flex-col items-center gap-1.5 rounded-[10px] border border-[var(--sw-line)] bg-[image:var(--sw-btn-grey)] px-2.5 py-3 text-[13px] font-semibold text-[var(--sw-fg)] shadow-[var(--sw-tile-shadow)] transition-[transform,filter,box-shadow] duration-150 hover:brightness-[1.02] active:translate-y-[1.5px] active:shadow-[var(--sw-btn-shadow-grey-active)]"
          >
            <span className={`grid h-9 w-9 place-items-center rounded-[8px] ${meta.tone}`} aria-hidden>
              <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </span>
            <span className="max-w-full truncate">{a.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Cook tonight: calm Tamarind tactile card with Lucide ChefHat badge. */
export function HomeCookTonight() {
  const cookNow = useCookNow();
  const prefetch = usePrefetchRecipe();
  const first = cookNow.data?.[0];
  if (!first) return null;
  const tag = cookNowTag(first);
  return (
    <Link
      {...pressIn(() => prefetch(first.recipe.id))}
      href={recipeHref(first.recipe.id)}
      data-home="cook-tonight"
      className="flex items-center gap-3 rounded-[10px] border border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-3.5 py-3 text-left text-[var(--sw-fg)] shadow-[var(--sw-tile-shadow)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[var(--sw-tint)]/55 active:translate-y-[1px] active:shadow-[var(--sw-btn-shadow-grey-active)]"
    >
      <span
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] border border-[var(--sw-line)] bg-[var(--sw-tint)] text-[var(--sw-link)]"
      >
        <ChefHat className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--sw-link)]">COOK TONIGHT</span>
        <span className="mt-0.5 block truncate text-[16px] font-semibold leading-snug">{first.recipe.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[var(--sw-muted)]">{tag.text}</span>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sw-muted)]" strokeWidth={2.2} aria-hidden />
    </Link>
  );
}
