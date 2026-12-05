"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { listenForDrags, prefersReducedMotion } from "@/lib/gestures";
import { normalizePath, transitions } from "@/lib/transitions";
import { isTabActiveIn, kitchenTabs, type AddAction, type KitchenNavLink } from "./nav";
import { barDirection } from "./tab-swipe";
import { rememberTab } from "./tab-preview";
import { navigate } from "./transition-ui";
import { kitchenIcon } from "./icons";

/**
 * Cookpool's mobile bottom navigation (cookpool-shared-kitchen KS-2, the prototype's bar):
 * - Full-width fixed 4-tab bar: Cook · Pantry · Shop · SplitEco (`NEW_FRAME_TABS`)
 * - Translucent blurred background with a hairline top border; active tab emerald, no pill
 * - No + button or menu (TSK-5's floating Add pill went; the add routes stay reachable)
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

function SplitEcoTabBar(_props: { onPickBill: (action: AddAction) => void }) {
  const pathname = usePathname();
  const tabs = kitchenTabs(true).filter((item): item is KitchenNavLink => item.kind === "link");
  const active = tabs.findIndex((item) => isTabActiveIn(true, item.id, pathname));
  const nav = React.useRef<HTMLElement>(null);
  const list = React.useRef<HTMLUListElement>(null);
  const [slideAt, setSlideAt] = React.useState<number | null>(null);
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
  }, [pathname]);

  const lit = slideAt ?? active;

  // The Shared Kitchen bar (KS-2, parity-inventory §1): four tabs, no + and no menu; translucent
  // white (dark #0F1419) with a blur and a hairline top border; active emerald, inactive slate-400.
  return (
    <nav
      ref={nav}
      aria-label="Main"
      data-toast-above=""
      data-vt-keep="tabs"
      data-gestures="off"
      data-ks-tabbar=""
      className="ks-root fixed inset-x-0 bottom-0 z-50 border-t border-slate-200/70 bg-white/95 px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl ks-dark:border-white/10 ks-dark:bg-[#0F1419]/95 md:hidden"
    >
      <ul ref={list} className="grid grid-cols-4 items-center">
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
                  "pressable flex flex-col items-center justify-center gap-1 rounded-xl py-1.5",
                  on ? "text-emerald-600 ks-dark:text-emerald-400" : "text-slate-400",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
                <span className="truncate text-[11px] font-semibold">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export const PLUS_TONES: Record<string, string> = {
  cook: "bg-[var(--sw-note-bg)] text-[var(--sw-note-fg)]",
  use: "bg-[var(--sw-ok-bg)] text-[var(--sw-ok-fg)]",
  buy: "bg-[var(--sw-tint)] text-[var(--sw-link)]",
};
