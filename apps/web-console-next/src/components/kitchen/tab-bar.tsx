"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { listenForDrags, prefersReducedMotion } from "@/lib/gestures";
import { normalizePath, transitions } from "@/lib/transitions";
import { PLUS_MENU, isTabActiveIn, kitchenTabs, type AddAction, type KitchenNavLink } from "./nav";
import { barDirection } from "./tab-swipe";
import { rememberTab } from "./tab-preview";
import { navigate } from "./transition-ui";
import { kitchenIcon } from "./icons";

/**
 * Cookpool's bottom tab bar, below 900px (CP-5): Home · Pantry · + Add ·
 * Groups · People. The centre Add is a raised circle that opens the Add
 * sheet, in the app's one primary green (SM-10: it was tomato, a second
 * "this is the action" colour). Fixed to the bottom with the home-indicator
 * inset; every cell is at least 60px tall.
 *
 * In the new frame (`newFrame`, cookpool-masala TM-4): Home · Kitchen · Money ·
 * You on a white floating bar with the + beside it (`FloatingTabBar`).
 */
export function KitchenTabBar({ onAdd, addOpen, newFrame = false, onPickBill }: { onAdd: () => void; addOpen: boolean; newFrame?: boolean; onPickBill?: (action: AddAction) => void }) {
  return newFrame ? <FloatingTabBar onPickBill={onPickBill ?? (() => onAdd())} /> : <TodayTabBar onAdd={onAdd} addOpen={addOpen} />;
}

/** Today's tab bar (prod): Home · Pantry · + Add · Groups · People. */
function TodayTabBar({ onAdd, addOpen }: { onAdd: () => void; addOpen: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      data-toast-above=""
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-safe backdrop-blur-md min-[900px]:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {kitchenTabs(false).map((item) => {
          if (item.kind === "action") {
            return (
              <li key={item.id} className="flex justify-center">
                <button
                  type="button"
                  onClick={onAdd}
                  aria-haspopup="dialog"
                  aria-expanded={addOpen}
                  className="group -mt-6 flex min-h-[64px] w-full flex-col items-center gap-1 rounded-xl text-xs font-medium text-foreground focus-visible:outline-none"
                >
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_hsl(var(--primary)/0.32)] ring-4 ring-card transition-transform group-active:scale-95 group-focus-visible:ring-ring">
                    <Plus className="h-7 w-7" strokeWidth={2.5} aria-hidden />
                  </span>
                  <span>{item.label}</span>
                </button>
              </li>
            );
          }
          const active = isTabActiveIn(false, item.id, pathname);
          const Icon = kitchenIcon(item.icon);
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-6 w-6" strokeWidth={active ? 2.4 : 1.9} aria-hidden />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A light tap of the motor as the bar's highlight crosses to another tab, where the phone has one; never with reduced motion. */
function tick(): void {
  if (prefersReducedMotion()) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(8);
  } catch {
    // Some browsers refuse vibrate outside a user gesture; a missing tick is fine.
  }
}

/**
 * The new frame's tab bar (cookpool-masala TM-4, the canvas's Play board): a
 * white bar floating 12px from the left and `--cp-bar-bottom` from the edge,
 * with the round + beside it on the right. Four tabs; the current one stretches
 * into a soft pill with its word, the others are icons alone. Sliding a finger
 * along the bar (RV-12) stretches the tab under it, with a light tick at each
 * crossing; lifting opens that tab. A plain tap is the link's.
 *
 * The + pops the four ways in (`PLUS_MENU`) out of itself, one after another;
 * the + turns into × while they show. Paid a bill asks for the group first,
 * through the Add sheet (`onPickBill`).
 *
 * From 1024px (cookpool-desktop DK-2) every piece is hidden: the desktop rail
 * (`DesktopRail`) holds the same four places and the +.
 */
function FloatingTabBar({ onPickBill }: { onPickBill: (action: AddAction) => void }) {
  const pathname = usePathname();
  const tabs = kitchenTabs(true).filter((item): item is KitchenNavLink => item.kind === "link");
  const active = tabs.findIndex((item) => isTabActiveIn(true, item.id, pathname));
  const nav = React.useRef<HTMLElement>(null);
  const list = React.useRef<HTMLUListElement>(null);
  const [slideAt, setSlideAt] = React.useState<number | null>(null);
  const [menu, setMenu] = React.useState(false);
  const activeRef = React.useRef(active);
  activeRef.current = active;
  const hrefs = tabs.map((t) => t.href).join(" ");

  React.useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const paths = hrefs.split(" ");
    let at = -1;
    let startX = 0;
    let swallow = 0;
    // The tab under a finger: the cells stretch, so read their boxes, not equal fifths.
    const tabAt = (x: number) => {
      const cells = Array.from(list.current?.children ?? []) as HTMLElement[];
      let best = 0;
      cells.forEach((cell, i) => {
        const r = cell.getBoundingClientRect();
        if (x >= r.left) best = i;
      });
      return best;
    };
    const onClick = (e: MouseEvent) => {
      if (performance.now() < swallow) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    el.addEventListener("click", onClick, true);
    const stop = listenForDrags(el, {
      begin(start) {
        startX = start.x;
        at = -1;
        return (dx, dy) => Math.abs(dx) > Math.abs(dy);
      },
      move(dx) {
        const next = tabAt(startX + dx);
        if (at === -1) {
          at = activeRef.current >= 0 ? activeRef.current : next;
          setSlideAt(at);
        }
        if (next === at) return;
        at = next;
        tick();
        requestAnimationFrame(() => setSlideAt(next));
      },
      end(_drag, cancelled) {
        const to = at;
        at = -1;
        swallow = performance.now() + 500;
        const from = activeRef.current;
        const direction = barDirection(from, to);
        const href = paths[to];
        const here = href !== undefined && normalizePath(window.location.pathname) === normalizePath(href);
        if (cancelled || to < 0 || !href || here) {
          setSlideAt(null);
          return;
        }
        rememberTab(window.location.pathname);
        const go = () => {
          if (!navigate(href, { kind: "tab" })) window.location.assign(href);
        };
        if (direction) transitions.tabSwiped(direction, go);
        else go();
        window.setTimeout(() => setSlideAt(null), 1500);
      },
    });
    return () => {
      stop();
      el.removeEventListener("click", onClick, true);
    };
  }, [hrefs]);

  React.useEffect(() => {
    setSlideAt(null);
    setMenu(false);
  }, [pathname]);

  // Escape closes the menu.
  React.useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const lit = slideAt ?? active;
  return (
    <>
      <div
        aria-hidden
        data-plus-scrim=""
        onClick={() => setMenu(false)}
        className={cn(
          "fixed inset-0 z-40 bg-[hsl(var(--foreground)/0.28)] min-[1024px]:hidden transition-opacity duration-300 motion-reduce:transition-none",
          menu ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <div
        id="plus-menu"
        role="menu"
        aria-label="Add"
        aria-hidden={!menu}
        className={cn("fixed right-3 z-50 flex flex-col items-end gap-2.5 min-[1024px]:hidden", menu ? "" : "pointer-events-none")}
        style={{ bottom: "calc(var(--cp-bar-top) + 12px)" }}
      >
        {PLUS_MENU.map((action, i) => {
          const delay = `${(menu ? PLUS_MENU.length - 1 - i : 0) * 45}ms`;
          const Icon = kitchenIcon(action.icon);
          const face = (
            <>
              <span className={cn("grid h-10 w-10 place-items-center rounded-[14px]", PLUS_TONES[action.id] ?? "bg-cp-accent-tint text-primary")}>
                <Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
              </span>
              {action.label}
            </>
          );
          const cls = cn(
            "flex h-[54px] origin-bottom-right items-center gap-2.5 rounded-[20px] bg-cp-card pl-2 pr-[18px] text-[15px] font-bold text-foreground shadow-[0_8px_24px_rgba(0,0,0,.10)]",
            "transition-[opacity,transform] duration-500 ease-[cubic-bezier(.3,1.35,.5,1)] motion-reduce:transition-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            menu ? "translate-y-0 scale-100 opacity-100" : "translate-y-5 scale-[.6] opacity-0",
          );
          return action.pickGroup ? (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              tabIndex={menu ? 0 : -1}
              className={cls}
              style={{ transitionDelay: delay }}
              onClick={() => {
                setMenu(false);
                onPickBill(action);
              }}
            >
              {face}
            </button>
          ) : (
            <Link
              key={action.id}
              href={action.href}
              role="menuitem"
              tabIndex={menu ? 0 : -1}
              className={cls}
              style={{ transitionDelay: delay }}
              onClick={() => setMenu(false)}
            >
              {face}
            </Link>
          );
        })}
      </div>
      <nav
        ref={nav}
        aria-label="Main"
        data-toast-above=""
        data-vt-keep="tabs"
        data-gestures="off"
        className="fixed bottom-[var(--cp-bar-bottom)] left-3 min-[1024px]:hidden right-[calc(12px+var(--cp-bar-h)+8px)] z-40 mx-auto box-border h-[var(--cp-bar-h)] max-w-lg rounded-[20px] bg-cp-nav-bg px-1.5 shadow-[0_10px_30px_rgba(43,29,20,.10)]"
      >
        <ul ref={list} className="relative flex h-full items-center gap-0.5">
          {tabs.map((item, i) => {
            const on = i === lit;
            const Icon = kitchenIcon(item.icon);
            return (
              <li
                key={item.id}
                data-tab-cell=""
                className="min-w-0 transition-[flex-grow] duration-[550ms] ease-[cubic-bezier(.3,1.25,.5,1)] motion-reduce:transition-none"
                style={{ flexGrow: on ? 2.3 : 1, flexBasis: 0 }}
              >
                <Link
                  href={item.href}
                  aria-current={i === active ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "flex h-[44px] items-center justify-center overflow-hidden rounded-[22px] transition-colors duration-300",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    on ? "gap-1.5 bg-cp-accent-tint text-primary" : "gap-0 text-cp-nav-ink",
                  )}
                >
                  <Icon className="h-[20px] w-[20px] shrink-0" strokeWidth={2} aria-hidden />
                  <span
                    aria-hidden
                    className={cn(
                      "overflow-hidden whitespace-nowrap text-[13px] font-bold transition-[max-width,opacity] duration-[550ms] ease-[cubic-bezier(.3,1.25,.5,1)] motion-reduce:transition-none",
                      on ? "max-w-[80px] opacity-100" : "max-w-0 opacity-0",
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <button
        type="button"
        data-plus=""
        aria-label={menu ? "Close" : "Add"}
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-controls="plus-menu"
        onClick={() => setMenu((m) => !m)}
        className="fixed bottom-[var(--cp-bar-bottom)] right-3 z-50 grid min-[1024px]:hidden h-[var(--cp-bar-h)] w-[var(--cp-bar-h)] place-items-center rounded-[20px] bg-primary text-primary-foreground shadow-[0_10px_26px_hsl(var(--primary)/0.32)] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Plus
          className={cn("h-6 w-6 transition-transform duration-[550ms] ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none", menu ? "rotate-[135deg]" : "")}
          strokeWidth={2.6}
          aria-hidden
        />
      </button>
    </>
  );
}

export const PLUS_TONES: Record<string, string> = {
  bill: "bg-cp-accent-tint text-primary",
  cook: "bg-cp-soon-tint text-cp-soon",
  use: "bg-cp-owed-tint text-cp-owed",
  buy: "bg-cp-slate-tint text-cp-slate",
};

/** Money's own pages (`/money`, `/money?side=people`, a person's page): the boards' tab bar. */
export function isMoneyBoardPath(pathname: string | null | undefined): boolean {
  return pathname === "/money" || (pathname?.startsWith("/money/") ?? false);
}
