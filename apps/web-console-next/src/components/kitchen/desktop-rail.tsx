"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import { CookingPot, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { CanvasFace, CanvasRailItem } from "@/components/canvas/kit";
import { NEW_FRAME_TABS, PLUS_MENU, isTabActiveIn, type AddAction } from "./nav";
import { kitchenIcon } from "./icons";
import { PLUS_TONES } from "./tab-bar";
import { SessionBar } from "./session-bar";
import { useProfile } from "./data";
import { useMyBalances } from "./people-data";
import { shownName } from "./you";
import { RAIL_DOCK_ID } from "./rail-dock";

/** The desktop breakpoint (cookpool-desktop design §1): the rail replaces the floating tab bar from here. */
export const DESKTOP_MIN = 1024;

/** Whether the person owns a group, so the rail shows the admin console link (design §2). */
export function ownsAGroup(groups: readonly { role: string }[] | null | undefined): boolean {
  return (groups ?? []).some((g) => g.role === "owner");
}

/**
 * The desktop rail (cookpool-desktop DK-2, design §2): from 1024px, in the new
 * frame, a sticky 248px left rail in place of the floating tab bar. The app
 * mark; Home · Kitchen · Money · You (the active one as the tab bar's tinted
 * pill with its word); the + as a full-width primary button whose menu
 * (`PLUS_MENU`) opens as a popover beside it; and at the foot the cooking
 * session's bar (when one is open), a quiet admin console link for owners and
 * your avatar. Hidden below 1024px by CSS, so the phone frame is untouched.
 */
export function DesktopRail({ onPickBill }: { onPickBill: (action: AddAction) => void }) {
  const pathname = usePathname();
  const profile = useProfile();
  const balances = useMyBalances();
  const [menu, setMenu] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const name = profile.data ? shownName(profile.data) : "";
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

  return (
    <aside
      aria-label="Cookpool"
      data-rail=""
      data-vt-keep="rail"
      className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col gap-2 overflow-visible bg-background px-4 pb-4 pt-6 min-[1024px]:flex"
    >
      <Link href="/home" aria-label="cookpool home" className="mb-4 inline-flex items-center gap-2.5 rounded-[14px] px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-[11px] bg-primary text-primary-foreground">
          <CookingPot className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <span className="text-[18px] font-extrabold tracking-tight">cookpool</span>
      </Link>

      <nav aria-label="Main">
        <ul className="flex flex-col gap-1">
          {NEW_FRAME_TABS.map((item) => {
            const Icon = kitchenIcon(item.icon);
            return (
              <li key={item.id}>
                <CanvasRailItem
                  href={item.href}
                  label={item.label}
                  active={isTabActiveIn(true, item.id, pathname)}
                  icon={<Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={2} aria-hidden />}
                />
              </li>
            );
          })}
        </ul>
      </nav>

      <div ref={box} className="relative mt-3">
        <button
          type="button"
          data-plus=""
          aria-haspopup="menu"
          aria-expanded={menu}
          aria-controls="rail-plus-menu"
          onClick={() => setMenu((m) => !m)}
          className="cv-press flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] bg-primary text-[16px] font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus className={cn("h-6 w-6 transition-transform duration-300 motion-reduce:transition-none", menu && "rotate-[135deg]")} strokeWidth={2.6} aria-hidden />
          Add
        </button>
        {menu ? (
          <div id="rail-plus-menu" role="menu" aria-label="Add" className="absolute left-[calc(100%+12px)] top-0 z-50 flex w-max flex-col gap-2.5">
            {PLUS_MENU.map((action) => {
              const Icon = kitchenIcon(action.icon);
              const cls =
                "cv-rise flex h-[54px] items-center gap-2.5 rounded-[20px] bg-cp-card pl-2 pr-[18px] text-left text-[15px] font-bold text-foreground shadow-[0_8px_24px_rgba(0,0,0,.10)] hover:bg-cp-accent-tint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
              const face = (
                <>
                  <span className={cn("grid h-10 w-10 place-items-center rounded-[14px]", PLUS_TONES[action.id] ?? "bg-cp-accent-tint text-primary")}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
                  </span>
                  {action.label}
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

      <div className="mt-auto flex flex-col gap-2">
        <div id={RAIL_DOCK_ID} data-rail-dock="" />
        <SessionBar rail />
        {owner ? (
          <Link
            href="/account"
            data-rail-admin=""
            className="flex min-h-10 items-center rounded-[14px] px-3 text-[13px] font-semibold text-muted-foreground hover:bg-cp-accent-tint/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Admin console
          </Link>
        ) : null}
        <Link
          href="/you"
          aria-label={name ? `You: ${name}` : "You"}
          className="flex min-h-12 items-center gap-3 rounded-[18px] px-2 py-1.5 hover:bg-cp-accent-tint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CanvasFace name={name || "?"} size={36} me />
          <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{name}</span>
        </Link>
      </div>
    </aside>
  );
}
