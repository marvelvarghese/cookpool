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
 * Cookpool's mobile bottom navigation + floating primary action pill (TSK-5),
 * matching SplitEco's mobile convention:
 * - Full-width fixed 4-tab bar with hairline top border (`border-t border-[var(--sw-line)] bg-[var(--sw-bg)]`)
 * - Active tab highlighted with a soft tinted rounded-2xl pill (`bg-[var(--sw-tint)]`)
 * - Floating primary action pill ("+ Add") above the bottom-right corner that opens `PLUS_MENU`
 * - Hidden on desktop (`md:hidden`), where `DesktopTopBar` + `DesktopRail` take over.
 */
export function KitchenTabBar({
  onAdd,
  addOpen: _addOpen,
  newFrame: _newFrame = true,
  onPickBill,
}: {
  onAdd: () => void;
  addOpen: boolean;
  newFrame?: boolean;
  onPickBill?: (action: AddAction) => void;
}) {
  return <SplitEcoTabBar onPickBill={onPickBill ?? (() => onAdd())} />;
}

function tick(): void {
  if (prefersReducedMotion()) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(8);
  } catch {
    // Ignore when vibrate is disallowed outside gesture.
  }
}

function SplitEcoTabBar({ onPickBill }: { onPickBill: (action: AddAction) => void }) {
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
          "fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 md:hidden motion-reduce:transition-none",
          menu ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <div
        id="plus-menu"
        role="menu"
        aria-label="Add"
        aria-hidden={!menu}
        className={cn(
          "fixed bottom-[calc(env(safe-area-inset-bottom)+126px)] right-4 z-50 flex flex-col items-end gap-2 md:hidden",
          menu ? "" : "pointer-events-none",
        )}
      >
        {PLUS_MENU.map((action, i) => {
          const delay = `${(menu ? PLUS_MENU.length - 1 - i : 0) * 35}ms`;
          const Icon = kitchenIcon(action.icon);
          const face = (
            <>
              <span
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-full",
                  PLUS_TONES[action.id] ?? "bg-[var(--sw-tint)] text-[var(--sw-link)]",
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden />
              </span>
              <span>{action.label}</span>
            </>
          );
          const cls = cn(
            "flex h-11 origin-bottom-right items-center gap-2.5 rounded-full border border-[var(--sw-line)] bg-[var(--sw-bg)] pl-2 pr-4 text-[15px] font-semibold text-[var(--sw-fg)] shadow-[0_4px_14px_rgba(0,0,0,0.2)]",
            "transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
            menu ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-90 opacity-0",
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

      {/* Calm tactile 3D floating action pill above bottom-right of tab bar */}
      <button
        type="button"
        data-plus=""
        aria-label={menu ? "Close" : "Add"}
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-controls="plus-menu"
        onClick={() => setMenu((m) => !m)}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+70px)] right-4 z-50 inline-flex items-center gap-2 rounded-full border border-[var(--sw-teal)] bg-[var(--sw-teal)] bg-[image:var(--sw-btn-primary)] px-4 py-2.5 text-[15px] font-semibold text-white shadow-[var(--sw-btn-shadow-primary)] transition-[transform,filter,box-shadow] duration-150 hover:brightness-[1.04] active:translate-y-[1.5px] active:shadow-[var(--sw-btn-shadow-primary-active)] md:hidden"
      >
        <Plus
          className={cn("h-5 w-5 transition-transform duration-200 motion-reduce:transition-none", menu && "rotate-45")}
          strokeWidth={2.5}
          aria-hidden
        />
        <span>{menu ? "Close" : "Add"}</span>
      </button>

      {/* SplitEco-style full-width fixed 4-tab bottom bar */}
      <nav
        ref={nav}
        aria-label="Main"
        data-toast-above=""
        data-vt-keep="tabs"
        data-gestures="off"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--sw-line)] bg-[var(--sw-bg)] px-2 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
      >
        <ul ref={list} className="grid grid-cols-4 gap-1">
          {tabs.map((item, i) => {
            const on = i === lit;
            const Icon = kitchenIcon(item.icon);
            return (
              <li key={item.id} data-tab-cell="" className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={i === active ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "relative flex flex-col items-center gap-0.5 rounded-2xl py-1 text-[13px] transition-colors",
                    on ? "font-semibold text-[var(--sw-link)]" : "text-[var(--sw-muted)]",
                  )}
                >
                  {on ? (
                    <span
                      aria-hidden
                      className="absolute inset-x-2 inset-y-0 rounded-2xl bg-[var(--sw-tint)]"
                    />
                  ) : null}
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={on ? 2.4 : 1.9} aria-hidden />
                  </span>
                  <span className="relative truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

export const PLUS_TONES: Record<string, string> = {
  cook: "bg-cp-soon-tint text-cp-soon",
  use: "bg-cp-owed-tint text-cp-owed",
  buy: "bg-cp-slate-tint text-cp-slate",
};
