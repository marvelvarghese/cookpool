"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLayerBack } from "@/components/canvas/kit";

/**
 * The prototype's bottom sheet (`showModal`, parity-inventory §1): a blurred backdrop, a white
 * (dark #121821) sheet rising from the bottom with a drag handle. Tapping the backdrop, Escape,
 * the phone's Back (`useLayerBack`) or dragging the sheet down more than 85px closes it; a
 * shorter drag springs back. Drags that start on a field are ignored, and the drag only takes
 * over while the sheet is scrolled to its top. Closing plays the 220ms slide down first.
 */
export const KS_SHEET_EXIT_MS = 220;
export const KS_SHEET_CLOSE_PX = 85;

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export interface KsSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** The dialog's accessible name (or point `labelledBy` at the header's title). */
  label?: string;
  labelledBy?: string;
  className?: string;
}

/** Whether a drag that begins on this element should be left to it (fields keep their own gestures). */
export function ksDragIgnored(target: EventTarget | null): boolean {
  const el = target as { closest?: (s: string) => unknown } | null;
  return !!el?.closest?.("input, textarea, select, [data-ks-nodrag]");
}

export function KsSheet({ open, onClose, children, label, labelledBy, className }: KsSheetProps) {
  const [mounted, setMounted] = React.useState(open);
  const [leaving, setLeaving] = React.useState(false);
  const sheet = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;

  // Open → mount; closed → play the exit, then unmount.
  React.useEffect(() => {
    if (open) {
      setMounted(true);
      setLeaving(false);
      return;
    }
    if (!mounted) return;
    setLeaving(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setLeaving(false);
    }, KS_SHEET_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open, mounted]);

  useLayerBack(open, onClose);

  // Focus: into the sheet on open, back to what had it on close; Escape closes; Tab stays inside.
  React.useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const node = sheet.current;
    node?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Swipe down to close (pointer events cover touch and mouse).
  React.useEffect(() => {
    const node = sheet.current;
    if (!mounted || !node) return;
    let startY = 0;
    let dy = 0;
    let tracking = false;
    let dragging = false;
    let pointer = -1;
    const reset = () => {
      tracking = false;
      dragging = false;
      pointer = -1;
    };
    const onDown = (e: PointerEvent) => {
      if (ksDragIgnored(e.target) || (e.pointerType === "mouse" && e.button !== 0)) return;
      tracking = true;
      dragging = false;
      startY = e.clientY;
      dy = 0;
      pointer = e.pointerId;
    };
    const onMove = (e: PointerEvent) => {
      if (!tracking || e.pointerId !== pointer) return;
      dy = e.clientY - startY;
      if (!dragging) {
        if (dy < -8) return reset();
        if (dy > 8 && node.scrollTop <= 1) {
          dragging = true;
          node.style.transition = "none";
          try {
            node.setPointerCapture(pointer);
          } catch {
            // The pointer may already be gone.
          }
        } else return;
      }
      e.preventDefault();
      node.style.transform = `translate3d(0, ${Math.max(0, dy)}px, 0)`;
    };
    const onUp = (e: PointerEvent) => {
      if (!tracking || e.pointerId !== pointer) return;
      const was = dragging;
      reset();
      if (!was) return;
      if (dy > KS_SHEET_CLOSE_PX) {
        node.style.transition = "";
        node.style.transform = "";
        closeRef.current();
      } else {
        node.style.transition = "transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)";
        node.style.transform = "translate3d(0, 0, 0)";
      }
    };
    node.addEventListener("pointerdown", onDown);
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", onUp);
    node.addEventListener("pointercancel", onUp);
    return () => {
      node.removeEventListener("pointerdown", onDown);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", onUp);
      node.removeEventListener("pointercancel", onUp);
    };
  }, [mounted]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      data-ks-sheet-root=""
      className={cn(
        "ks-root fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 backdrop-blur-sm",
        leaving ? "backdrop-exit" : "backdrop-enter",
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cn(
          "no-scrollbar max-h-[90%] w-full max-w-[480px] touch-pan-y overflow-y-auto rounded-t-[26px] bg-white shadow-2xl outline-none ks-dark:bg-[#121821]",
          leaving ? "sheet-exit" : "sheet-enter",
          className,
        )}
      >
        <div className="flex cursor-grab justify-center py-2.5 active:cursor-grabbing" aria-hidden>
          <div className="h-1.5 w-10 rounded-full bg-slate-200 ks-dark:bg-white/15" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A sheet's header row (prototype): an optional back chevron (w-8 rounded-lg), an optional
 * emerald eyebrow over the title (font-display bold), and the close button (w-9 rounded-xl, x).
 */
export function KsSheetHeader({
  title,
  eyebrow,
  subtitle,
  onClose,
  onBack,
  titleId,
  trailing,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose?: () => void;
  onBack?: () => void;
  titleId?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {onBack ? (
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 ks-dark:bg-white/10 ks-dark:text-white"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? <span className="text-[11px] font-bold text-emerald-600 ks-dark:text-emerald-400">{eyebrow}</span> : null}
          <h2
            id={titleId}
            className={cn("font-ks-display truncate font-bold text-slate-900 ks-dark:text-white", eyebrow || onBack ? "text-base" : "text-lg")}
          >
            {title}
          </h2>
          {subtitle ? <p className="text-xs text-slate-500 ks-dark:text-slate-400">{subtitle}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {trailing}
        {onClose ? (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 ks-dark:bg-white/10 ks-dark:text-white"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}
