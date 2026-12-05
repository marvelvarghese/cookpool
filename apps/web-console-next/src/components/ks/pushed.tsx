"use client";

import * as React from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { useBack } from "@/components/kitchen/back-ui";
import type { BackKnown } from "@/components/kitchen/back";

/**
 * A pushed (non-tab) screen in the Shared Kitchen look (KS-16). Laid out like `KsTabScreen`: pinned to
 * the viewport, a solid strip under the status bar, the header (round back button, display title,
 * optional subline and action) fixed on top and only the body scrolling. `ks-legacy` remaps the old
 * Tamarind tokens so screens still built from KCard/K_BUTTON/the canvas kit wear the KS palette.
 * From md up it is an ordinary column in the desktop frame.
 */

/** The round back button the prototype's pushed screens wear. */
export function KsBackButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back"
      className={cn(
        "pressable grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200/80 bg-white text-slate-700 shadow-sm",
        "ks-dark:border-white/10 ks-dark:bg-[#121821] ks-dark:text-slate-200",
        className,
      )}
    >
      <ChevronLeft className="h-5 w-5" aria-hidden />
    </button>
  );
}

function OwnBack({ known }: { known?: BackKnown | undefined }) {
  const back = useBack(known);
  return <KsBackButton onClick={back} />;
}

export interface KsPushedScreenProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right side of the header row. */
  action?: React.ReactNode;
  /** What Back knows about this screen's parent (back-ui's `useBack`). */
  back?: BackKnown | undefined;
  /** Replaces the default back action (e.g. a step inside a flow). */
  onBack?: (() => void) | undefined;
  /** No back button (a screen opened from outside with nowhere to go back to). */
  noBack?: boolean;
  /** Extra header content under the title row (search, segmented control); stays put. */
  header?: React.ReactNode;
  /** Pinned under the scroller (a held action bar). */
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children?: React.ReactNode;
}

export function KsPushedScreen({ title, subtitle, action, back, onBack, noBack, header, footer, className, bodyClassName, children }: KsPushedScreenProps) {
  const backButton = noBack ? null : onBack ? <KsBackButton onClick={onBack} /> : <OwnBack known={back} />;
  return (
    <div
      data-ks="pushed-screen"
      className={cn(
        "ks-root ks-legacy cookpool-canvas fixed inset-0 z-[5] flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] font-ks",
        "md:static md:inset-auto md:z-auto md:min-h-[calc(100dvh-8rem)] md:overflow-visible md:pt-0",
        className,
      )}
    >
      <div data-ks="sticky-header" className="relative z-10 shrink-0 px-5 pb-3 pt-3">
        <div className="flex items-center gap-3">
          {backButton}
          <div className="min-w-0 flex-1">
            {title ? <h1 className="truncate font-ks-display text-[22px] font-bold leading-tight text-slate-900 ks-dark:text-white">{title}</h1> : null}
            {subtitle ? <p className="truncate text-xs text-slate-500 ks-dark:text-slate-400">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
        {header ? <div className="mt-3">{header}</div> : null}
      </div>
      <div
        data-ks="pushed-scroller"
        className={cn(
          "no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-[calc(max(10px,env(safe-area-inset-bottom))+64px)] [-webkit-overflow-scrolling:touch] md:overflow-visible md:pb-6",
          footer ? "pb-4" : null,
          bodyClassName,
        )}
      >
        {children}
      </div>
      {footer ? <div className="shrink-0 px-5 pb-[calc(max(10px,env(safe-area-inset-bottom))+64px)] pt-2 md:pb-4">{footer}</div> : null}
    </div>
  );
}
