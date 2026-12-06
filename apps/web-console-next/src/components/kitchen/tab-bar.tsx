"use client";

import * as React from "react";
import Link from "./link";
import { usePathname } from "next/navigation";
import { Camera, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { NEW_FRAME_TABS, isTabActiveIn } from "./nav";
import { kitchenIcon } from "./icons";
import { useAddNav } from "./add-nav-context";

/**
 * Cookpool's mobile bottom navigation (cookpool-clay-kitchen CK-2):
 * - 5-slot grid: Cook | Pantry | [raised center + Add / Capture] | Activity | SplitEco
 * - Warm Mud & Clay translucent bar (`bg-white/95 ks-dark:bg-[#17110D]/95`)
 * - Active tab `#8C6239` (dark `#C89F7B`), inactive `slate-400`
 * - Center button navigates to `/add`, or morphs to `Capture` / commits when `/add` registers a handler
 * - Hidden on desktop (`md:hidden`), where `DesktopTopBar` + `DesktopRail` take over.
 */
export function KitchenTabBar() {
  return <SplitEcoTabBar />;
}

function SplitEcoTabBar() {
  const pathname = usePathname();
  const { state: addNav } = useAddNav();
  const tabs = NEW_FRAME_TABS;
  const leftTabs = tabs.slice(0, 2);
  const rightTabs = tabs.slice(2);
  const isOnAdd = pathname === "/add" || pathname?.startsWith("/add/");
  const isCapture = isOnAdd && addNav?.mode === "capture";

  const centerClass = cn(
    "pressable flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200",
    isCapture
      ? "border border-[#4A3728]/70 bg-white text-[#4A3728] ks-dark:border-[#C89F7B]/80 ks-dark:bg-[#241B15] ks-dark:text-[#E6CCB2]"
      : "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950",
  );

  const renderTab = (item: (typeof tabs)[number]) => {
    const on = isTabActiveIn(item.id, pathname);
    const Icon = kitchenIcon(item.icon);
    return (
      <div key={item.id} data-tab-cell="" className="min-w-0">
        <Link
          href={item.href}
          aria-current={on ? "page" : undefined}
          aria-label={item.label}
          className={cn(
            "pressable flex flex-col items-center justify-center gap-1 rounded-xl py-1.5",
            on ? "text-[#8C6239] ks-dark:text-[#C89F7B]" : "text-slate-400",
          )}
        >
          <Icon className="h-5 w-5" aria-hidden />
          <span className="truncate text-[11px] font-semibold">{item.label}</span>
        </Link>
      </div>
    );
  };

  return (
    <nav
      aria-label="Main"
      data-toast-above=""
      data-vt-keep="tabs"
      data-gestures="off"
      data-ks-tabbar=""
      className="ks-root fixed inset-x-0 bottom-0 z-50 border-t border-slate-200/70 bg-white/95 px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl transition-all duration-300 ks-dark:border-white/10 ks-dark:bg-[#17110D]/95 md:hidden"
    >
      <div className="grid grid-cols-5 items-center">
        {leftTabs.map(renderTab)}

        <div className="-mt-6 flex flex-col items-center justify-center">
          <div className="rounded-full border border-slate-200/60 bg-white/95 p-1.5 shadow-[0_-6px_16px_-4px_rgba(74,55,40,0.10)] ks-dark:border-white/10 ks-dark:bg-[#17110D]/95">
            {isOnAdd && addNav?.onAction ? (
              <button type="button" onClick={addNav.onAction} aria-label={isCapture ? "Capture" : "Add"} className={centerClass}>
                {isCapture ? <Camera className="h-5 w-5 stroke-[1.75]" aria-hidden /> : <Plus className="h-5 w-5 stroke-[1.75]" aria-hidden />}
              </button>
            ) : (
              <Link href="/add" aria-label="Add" className={centerClass}>
                <Plus className="h-5 w-5 stroke-[1.75]" aria-hidden />
              </Link>
            )}
          </div>
          <span className="mt-0.5 text-[10px] font-semibold text-[#4A3728] ks-dark:text-[#E6CCB2]">
            {isCapture ? "Capture" : "Add"}
          </span>
        </div>

        {rightTabs.map(renderTab)}
      </div>
    </nav>
  );
}

export const PLUS_TONES: Record<string, string> = {
  cook: "bg-[var(--sw-note-bg)] text-[var(--sw-note-fg)]",
  use: "bg-[var(--sw-ok-bg)] text-[var(--sw-ok-fg)]",
  buy: "bg-[var(--sw-tint)] text-[var(--sw-link)]",
};
