"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  PackagePlus,
  Plus,
  PlusCircle,
  ReceiptText,
  Search,
  Shield,
  ShoppingBasket,
  Tag,
  User,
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
        "relative flex w-full items-center gap-2.5 rounded-[10px] border px-2.5 text-left transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        small ? "py-1.5 text-[14px]" : "py-2 text-[15px]",
        active
          ? "border-[var(--sw-line)] bg-[var(--sw-tint)]/80 font-semibold text-[var(--sw-link)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1px_2px_rgba(43,29,20,0.05)]"
          : "border-transparent font-medium text-[var(--sw-muted)] hover:bg-[var(--sw-bg-3)]/70 hover:text-[var(--sw-fg)]",
      )}
    >
      {active ? (
        <span aria-hidden className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[var(--sw-teal)]" />
      ) : null}
      {children}
    </Link>
  );
}

function SideHeader({ label, addHref, addLabel }: { label: string; addHref?: string; addLabel?: string }) {
  return (
    <div className="mt-4 mb-1 flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-muted)]">
      <span>{label}</span>
      {addHref ? (
        <Link
          href={addHref}
          className="rounded-full px-1.5 py-0.5 font-semibold normal-case text-[var(--sw-link)] transition-colors hover:bg-[var(--sw-tint)]"
        >
          {addLabel ?? "+ add"}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * SplitEco-style 50px desktop top bar in Cookpool's calm 3D Tamarind gradient.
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
      className="hidden shrink-0 border-b border-[var(--sw-teal)] bg-[var(--sw-teal)] bg-[image:var(--sw-btn-primary)] pt-safe text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_8px_rgba(43,29,20,0.16)] md:block"
    >
      <div className="mx-auto flex h-[50px] max-w-[1110px] items-center justify-between px-4">
        <Link
          href="/home"
          aria-label="Cookpool home"
          className="flex items-center gap-2 rounded-[8px] px-1 py-0.5 text-[19px] font-semibold tracking-tight text-white transition-opacity hover:opacity-95"
        >
          <CookpoolBrandMark size={28} inverse />
          <span>Cookpool</span>
        </Link>

        <div className="relative flex items-center gap-2">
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
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition-[background-color,transform] hover:bg-white/15 hover:text-white active:scale-95"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1.5 pr-2.5 text-[14px] font-semibold text-white transition-[background-color,transform] hover:bg-white/20 active:scale-[0.98]"
          >
            <PatternAvatar seed={profile.data?.id ?? name} initial={name.slice(0, 1)} size={26} />
            <span className="max-w-[140px] truncate">{name}</span>
            <ChevronDown className={cn("h-4 w-4 opacity-85 transition-transform duration-150", menuOpen && "rotate-180")} />
          </button>

          {menuOpen ? (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <ul
                role="menu"
                className="absolute right-0 top-[calc(100%+8px)] z-50 w-[224px] rounded-[12px] border border-[var(--sw-line)] bg-[var(--sw-bg)] p-1.5 text-[14px] font-medium text-[var(--sw-fg)] shadow-[0_12px_32px_rgba(43,29,20,0.16),0_2px_6px_rgba(43,29,20,0.08)]"
              >
                {[
                  { label: "Your account", href: "/you", icon: User },
                  { label: "Start a kitchen", href: "/groups?new=1", icon: PlusCircle },
                  { label: "Add pantry item", href: "/pantry/new", icon: PackagePlus },
                  { label: "Bought groceries", href: "/pantry/run", icon: ReceiptText },
                  { label: "Shopping list", href: "/pantry/list", icon: ClipboardList },
                  ...(owner ? [{ label: "Admin console", href: "/account", icon: Shield }] : []),
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[var(--sw-fg)] transition-colors hover:bg-[var(--sw-tint)] hover:text-[var(--sw-link)]"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[var(--sw-muted)]" strokeWidth={2} aria-hidden />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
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
            className="absolute left-0 top-[calc(100%+8px)] z-50 flex w-[216px] flex-col gap-0.5 overflow-hidden rounded-[12px] border border-[var(--sw-line)] bg-[var(--sw-bg)] p-1.5 shadow-[0_12px_32px_rgba(43,29,20,0.16),0_2px_6px_rgba(43,29,20,0.08)]"
          >
            {PLUS_MENU.map((action) => {
              const Icon = kitchenIcon(action.icon);
              const cls =
                "flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[14px] font-semibold text-[var(--sw-fg)] transition-colors hover:bg-[var(--sw-tint)] hover:text-[var(--sw-link)] focus-visible:outline-none";
              const face = (
                <>
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", PLUS_TONES[action.id] ?? "bg-[var(--sw-tint)] text-[var(--sw-link)]")}>
                    <Icon className="h-4 w-4" strokeWidth={2.1} aria-hidden />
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
      className="sticky top-0 hidden w-[220px] shrink-0 space-y-3 px-3.5 pt-4 text-[14px] text-[var(--sw-fg)] lg:block"
    >
      <div className="space-y-2.5 rounded-[12px] border border-[var(--sw-line)] bg-[var(--sw-bg)] p-3 shadow-[0_1px_3px_rgba(43,29,20,0.04)]">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-muted)]">
          Quick actions
        </h3>
        <div className="flex flex-col gap-2">
          <Link href="/pantry/new" className={cn(SW_BTN, SW_BTN_PRIMARY, "w-full text-[13px]")}>
            <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
            <span>Add pantry item</span>
          </Link>
          <Link href="/pantry/run" className={cn(SW_BTN, SW_BTN_ORANGE, "w-full text-[13px]")}>
            <ReceiptText className="h-4 w-4" strokeWidth={2} aria-hidden />
            <span>Bought groceries</span>
          </Link>
          <Link href="/pantry/list" className={cn(SW_BTN, SW_BTN_GREY, "w-full text-[13px]")}>
            <ShoppingBasket className="h-4 w-4 text-[var(--sw-link)]" strokeWidth={2} aria-hidden />
            <span>To buy{buyCount > 0 ? ` (${buyCount})` : ""}</span>
          </Link>
        </div>
      </div>

      <div className="rounded-[12px] border border-[var(--sw-line)] bg-[var(--sw-bg)] p-3 shadow-[0_1px_3px_rgba(43,29,20,0.04)]">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-muted)]">
          Your kitchens
        </h3>
        <p className="mt-1.5 text-[13px] leading-snug text-[var(--sw-muted)]">
          {kitchenCount === 0
            ? "Just your personal pantry."
            : `${kitchenCount} shared ${kitchenCount === 1 ? "kitchen" : "kitchens"} synced with SplitEco.`}
        </p>
        <Link
          href="/groups"
          className="mt-2.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--sw-link)] hover:underline"
        >
          <span>Manage kitchens</span>
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden />
        </Link>
      </div>
    </aside>
  );
}
