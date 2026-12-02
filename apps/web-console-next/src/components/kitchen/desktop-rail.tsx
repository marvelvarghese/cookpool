"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ClipboardList,
  Plus,
  Search,
  ShoppingBasket,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { NEW_FRAME_TABS, PLUS_MENU, isTabActiveIn, type AddAction } from "./nav";
import { kitchenIcon } from "./icons";
import { PLUS_TONES } from "./tab-bar";
import { SessionBar } from "./session-bar";
import { useGroups, useProfile } from "./data";
import { useInbox } from "./inbox-data";
import { useMyBalances } from "./people-data";
import { useStaples } from "./kitchen-staples-data";
import { shoppingCount } from "./kitchen-staples";
import { shownName } from "./you";
import {
  CookpoolBrandMark,
  PatternAvatar,
  SW_BTN,
  SW_BTN_GREY,
  SW_BTN_ORANGE,
  SW_BTN_PRIMARY,
} from "./sw-ui";

/** Desktop breakpoint matching SplitEco (`md:` 768px for rail/top bar, `lg:` 1024px for right aside). */
export const DESKTOP_MIN = 768;

/** Whether the person owns a group, so the rail shows the admin console link. */
export function ownsAGroup(groups: readonly { role: string }[] | null | undefined): boolean {
  return (groups ?? []).some((g) => g.role === "owner");
}

function SideLink({
  active,
  href,
  small = false,
  children,
}: {
  active: boolean;
  href: string;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-full items-center gap-2 border-l-[6px] px-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        small ? "py-1 text-[14px]" : "py-1.5 text-[15px]",
        active
          ? "border-[var(--sw-teal)] bg-[var(--sw-tint)]/60 font-semibold text-[var(--sw-link)]"
          : "border-transparent text-[var(--sw-muted)] hover:bg-[var(--sw-bg-3)]/70 hover:text-[var(--sw-fg)]",
      )}
    >
      {children}
    </Link>
  );
}

function SideHeader({ label, addHref, addLabel }: { label: string; addHref?: string; addLabel?: string }) {
  return (
    <div className="mt-4 mb-1 flex items-center justify-between border-y border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--sw-muted)]">
      <span>{label}</span>
      {addHref ? (
        <Link href={addHref} className="font-normal normal-case text-[var(--sw-link)] hover:underline">
          {addLabel ?? "+ add"}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * SplitEco-style 50px desktop top bar in Cookpool's Tamarind primary color.
 * Hidden on mobile (< 768px), where screens render their own SplitEco phone header.
 */
export function DesktopTopBar() {
  const profile = useProfile();
  const balances = useMyBalances();
  const inbox = useInbox();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const name = profile.data ? shownName(profile.data) : "Account";
  const owner = ownsAGroup(balances.data?.groups);
  const unreadCount = (inbox.data?.items.length ?? 0) + (inbox.data?.asks?.length ?? 0);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header
      data-vt-keep="topbar"
      className="hidden shrink-0 border-b border-[var(--sw-teal)] bg-[var(--sw-teal)] pt-safe text-white shadow-[0_1px_2px_rgba(0,0,0,0.15)] md:block"
    >
      <div className="mx-auto flex h-[50px] max-w-[1110px] items-center justify-between px-4">
        <Link
          href="/home"
          aria-label="Cookpool home"
          className="flex items-center gap-2 rounded-[4px] text-[20px] font-semibold tracking-tight text-white hover:opacity-95"
        >
          <CookpoolBrandMark size={28} inverse />
          <span>Cookpool</span>
        </Link>

        <div className="relative flex items-center gap-1.5">
          <Link
            href="/you/notifications"
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
            className="relative rounded-[4px] p-1.5 text-white/90 hover:bg-black/10 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 ? (
              <span
                aria-hidden
                className="cv-num absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sw-neg)] px-1 text-[10px] font-semibold leading-none text-white ring-1 ring-[var(--sw-teal)]"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </Link>
          <Link
            href="/pantry?focus=1"
            aria-label="Search kitchen"
            className="rounded-[4px] p-1.5 text-white/90 hover:bg-black/10 hover:text-white"
          >
            <Search className="h-5 w-5" />
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-[4px] px-2 py-1 text-[15px] font-semibold text-white hover:bg-black/10"
          >
            <PatternAvatar seed={profile.data?.id ?? name} initial={name.slice(0, 1)} size={26} />
            <span className="max-w-[140px] truncate">{name}</span>
            <ChevronDown className="h-4 w-4 opacity-85" />
          </button>

          {menuOpen ? (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <ul
                role="menu"
                className="absolute right-0 top-[calc(100%+6px)] z-50 w-[210px] rounded-[4px] border border-black/20 bg-[var(--sw-bg)] py-1 text-[15px] font-normal text-[var(--sw-fg)] shadow-[0_5px_12px_rgba(0,0,0,0.2)]"
              >
                {[
                  { label: "Your account", href: "/you" },
                  { label: "Start a kitchen", href: "/groups?new=1" },
                  { label: "Add pantry item", href: "/pantry/new" },
                  { label: "Bought groceries", href: "/pantry/run" },
                  { label: "Shopping list", href: "/pantry/list" },
                  ...(owner ? [{ label: "Admin console", href: "/account" }] : []),
                ].map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block w-full px-4 py-1.5 text-left text-[var(--sw-fg)] hover:bg-[var(--sw-teal)] hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/**
 * SplitEco-style sticky 200px left navigation sidebar (desktop >= 768px).
 * Displays primary sections, the user's kitchens, shortcuts, and the + Add menu.
 */
export function DesktopRail({ onPickBill }: { onPickBill: (action: AddAction) => void }) {
  const pathname = usePathname();
  const groups = useGroups();
  const balances = useMyBalances();
  const [menu, setMenu] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const owner = ownsAGroup(balances.data?.groups);

  React.useEffect(() => setMenu(false), [pathname]);
  React.useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  const groupList = groups.data ?? [];

  return (
    <aside
      aria-label="Cookpool"
      data-rail=""
      data-vt-keep="rail"
      className="sticky top-0 hidden w-[200px] shrink-0 flex-col pb-6 pr-3 pt-4 text-[15px] md:flex"
    >
      <nav aria-label="Main" className="flex flex-col">
        {NEW_FRAME_TABS.map((item) => {
          const Icon = kitchenIcon(item.icon);
          const active = isTabActiveIn(true, item.id, pathname);
          return (
            <SideLink key={item.id} href={item.href} active={active}>
              <Icon
                className={cn("h-4 w-4 shrink-0", active ? "text-[var(--sw-link)]" : "text-[var(--sw-muted)]")}
                strokeWidth={2}
                aria-hidden
              />
              <span className="truncate">{item.label}</span>
            </SideLink>
          );
        })}

        <SideHeader label="Kitchens" addHref="/groups?new=1" addLabel="+ add" />
        {groupList.length === 0 ? (
          <p className="px-2 py-1 text-[13px] text-[var(--sw-muted)]">No shared kitchens yet.</p>
        ) : (
          groupList.slice(0, 8).map((g) => {
            const href = `/groups/${g.slug}`;
            const active = pathname === href || pathname?.startsWith(`${href}/`);
            return (
              <SideLink key={g.id} href={href} active={!!active} small>
                <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--sw-muted)]" aria-hidden />
                <span className="truncate">{g.name}</span>
              </SideLink>
            );
          })
        )}

        <SideHeader label="Shortcuts" />
        <SideLink href="/pantry/list" active={pathname === "/pantry/list"} small>
          <ClipboardList className="h-3.5 w-3.5 shrink-0 text-[var(--sw-muted)]" aria-hidden />
          <span className="truncate">Shopping list</span>
        </SideLink>
        <SideLink href="/explore" active={pathname === "/explore"} small>
          <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[var(--sw-muted)]" aria-hidden />
          <span className="truncate">Recipes</span>
        </SideLink>
      </nav>

      <div ref={box} className="relative mt-4 px-1">
        <button
          type="button"
          data-plus=""
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-controls="rail-plus-menu"
          onClick={() => setMenu((m) => !m)}
          className={cn(SW_BTN, SW_BTN_PRIMARY, "w-full")}
        >
          <Plus
            className={cn("h-4 w-4 transition-transform duration-200", menu && "rotate-45")}
            strokeWidth={2.5}
            aria-hidden
          />
          <span>Quick add</span>
        </button>

        {menu ? (
          <div
            id="rail-plus-menu"
            role="menu"
            aria-label="Add"
            className="absolute left-0 top-[calc(100%+6px)] z-50 flex w-[210px] flex-col overflow-hidden rounded-[6px] border border-[var(--sw-line-strong)] bg-[var(--sw-bg)] py-1 shadow-[0_5px_14px_rgba(0,0,0,0.18)]"
          >
            {PLUS_MENU.map((action) => {
              const Icon = kitchenIcon(action.icon);
              const cls =
                "flex items-center gap-2.5 px-3 py-2 text-left text-[14px] font-semibold text-[var(--sw-fg)] hover:bg-[var(--sw-tint)] focus-visible:outline-none";
              const face = (
                <>
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-[4px]", PLUS_TONES[action.id] ?? "bg-[var(--sw-tint)] text-[var(--sw-link)]")}>
                    <Icon className="h-4 w-4" strokeWidth={2} aria-hidden />
                  </span>
                  <span className="truncate">{action.label}</span>
                </>
              );
              return action.pickGroup ? (
                <button
                  key={action.id}
                  type="button"
                  role="menuitem"
                  className={cls}
                  onClick={() => {
                    setMenu(false);
                    onPickBill(action);
                  }}
                >
                  {face}
                </button>
              ) : (
                <Link key={action.id} href={action.href} role="menuitem" className={cls} onClick={() => setMenu(false)}>
                  {face}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col gap-2 px-1">
        <SessionBar rail />
        {owner ? (
          <Link
            href="/account"
            data-rail-admin=""
            className="rounded-[4px] px-2 py-1 text-[13px] text-[var(--sw-muted)] hover:bg-[var(--sw-bg-3)] hover:text-[var(--sw-fg)]"
          >
            Admin console
          </Link>
        ) : null}
      </div>
    </aside>
  );
}

/**
 * SplitEco-style contextual 220px right sidebar (desktop >= 1024px).
 * Displays quick kitchen actions, To-buy status, and quick navigation.
 */
export function DesktopRightAside() {
  const staples = useStaples();
  const groups = useGroups();
  const buyCount = staples.data ? shoppingCount(staples.data) : 0;
  const kitchenCount = groups.data?.length ?? 0;

  return (
    <aside
      aria-label="Kitchen summary"
      className="sticky top-0 hidden w-[220px] shrink-0 space-y-4 px-4 pt-4 text-[14px] text-[var(--sw-fg)] lg:block"
    >
      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sw-muted)]">
          Quick actions
        </h3>
        <div className="flex flex-col gap-1.5">
          <Link href="/pantry/new" className={cn(SW_BTN, SW_BTN_PRIMARY, "w-full text-[14px]")}>
            Add pantry item
          </Link>
          <Link href="/pantry/run" className={cn(SW_BTN, SW_BTN_ORANGE, "w-full text-[14px]")}>
            Bought groceries
          </Link>
          <Link href="/pantry/list" className={cn(SW_BTN, SW_BTN_GREY, "w-full text-[14px]")}>
            <ShoppingBasket className="h-4 w-4" aria-hidden />
            <span>To buy{buyCount > 0 ? ` (${buyCount})` : ""}</span>
          </Link>
        </div>
      </div>

      <div className="border-t border-[var(--sw-line)] pt-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sw-muted)]">
          Your kitchens
        </h3>
        <p className="mt-1 text-[13px] text-[var(--sw-muted)]">
          {kitchenCount === 0
            ? "Just your personal pantry."
            : `${kitchenCount} shared ${kitchenCount === 1 ? "kitchen" : "kitchens"} synced with SplitEco.`}
        </p>
        <Link
          href="/groups"
          className="mt-2 inline-block text-[13px] font-semibold text-[var(--sw-link)] hover:underline"
        >
          Manage kitchens →
        </Link>
      </div>
    </aside>
  );
}
