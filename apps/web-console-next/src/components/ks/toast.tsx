"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * The prototype's toast (parity-inventory §1): one pill at a time, an emerald dot and the
 * message, 1.7s on screen, then a 200ms fade down. `ksToast()` can be called from anywhere;
 * `KsToastRoot` (mounted once by the kitchen layout) draws it above the tab bar.
 */
export const KS_TOAST_MS = 1700;
const FADE_MS = 200;

interface ToastState {
  id: number;
  message: string;
}

let current: ToastState | null = null;
let seq = 0;
const listeners = new Set<(t: ToastState | null) => void>();

export function ksToast(message: string): void {
  current = { id: ++seq, message };
  listeners.forEach((l) => l(current));
}

export function KsToastRoot({ className }: { className?: string }) {
  const [toast, setToast] = React.useState<ToastState | null>(current);
  const [leaving, setLeaving] = React.useState(false);

  React.useEffect(() => {
    listeners.add(setToast);
    return () => {
      listeners.delete(setToast);
    };
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    setLeaving(false);
    const fade = window.setTimeout(() => setLeaving(true), KS_TOAST_MS);
    const gone = window.setTimeout(() => {
      if (current?.id === toast.id) current = null;
      setToast((t) => (t?.id === toast.id ? null : t));
    }, KS_TOAST_MS + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [toast]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "ks-root pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-[70] flex flex-col gap-2",
        className,
      )}
    >
      {toast ? (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-none mx-auto flex w-fit max-w-[88%] items-center gap-1.5 rounded-full bg-slate-900/85 px-3.5 py-1.5 text-[11px] font-medium text-white shadow-md backdrop-blur-md transition-all duration-200 ks-dark:bg-white/90 ks-dark:text-slate-950",
            leaving ? "translate-y-1 opacity-0" : "translate-y-0 opacity-100",
          )}
        >
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 ks-dark:bg-emerald-600" />
          <span className="truncate">{toast.message}</span>
        </div>
      ) : null}
    </div>
  );
}
