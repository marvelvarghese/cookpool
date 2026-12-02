"use client";

import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { OFFLINE_WRITE_TEXT, isOfflineRefusal } from "@/lib/connection";
import { TOAST_ABOVE_ATTR, toastLift } from "@/lib/toast-lift";

type ToastKind = "default" | "success" | "warning" | "error";

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string | undefined;
  /**
   * One button beside the message (Cookpool's "Undo", CP-8). Pressing it runs
   * `onClick` and closes the toast.
   */
  action?: { label: string; onClick: () => void } | undefined;
  /**
   * A second, quieter button before it (cookpool-pantry PN-7: Bought
   * again's "Change · Undo"). Pressing it runs `onClick` and closes the toast.
   */
  secondary?: { label: string; onClick: () => void } | undefined;
  /** How long it stays, in ms (default 4500; Infinity until closed). */
  duration?: number | undefined;
  /**
   * The person closed it (its ✕, a swipe, its action) or it timed out; not
   * called for `dismiss` (Cookpool PW-4: an offer that comes back later).
   */
  onClose?: (() => void) | undefined;
}

export type ToastInput = Omit<ToastItem, "id">;

interface ToastCtx {
  /** Show a toast; the id it returns can change or close it. */
  toast: (t: ToastInput) => number;
  /**
   * Change a toast in place (Cookpool SM-5: an optimistic write's toast shows
   * at once, then takes the server's words, or its refusal). A new
   * `duration` restarts its timer. Unknown ids (already closed) are ignored.
   */
  update: (id: number, patch: Partial<ToastInput>) => void;
  /** Close a toast now. */
  dismiss: (id: number) => void;
}

const Ctx = React.createContext<ToastCtx | null>(null);

export function useToast(): ToastCtx {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside ToastProvider");
  return c;
}

/**
 * A write held back offline (Cookpool PW-4) says so in one line, once: any
 * toast that only repeats it — the screen's own refusal, whose second line
 * is the same words — becomes that one line, or goes if it is already shown.
 */
const OFFLINE_TOAST: Omit<ToastItem, "id"> = { kind: "warning", title: OFFLINE_WRITE_TEXT, duration: 4000 };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const offlineId = React.useRef<number | null>(null);
  const toast = React.useCallback((t: ToastInput) => {
    if (isOfflineRefusal(t)) {
      if (offlineId.current !== null) return offlineId.current;
      const id = Date.now() + Math.random();
      offlineId.current = id;
      setItems((cur) => [...cur, { ...OFFLINE_TOAST, id }]);
      return id;
    }
    const id = Date.now() + Math.random();
    setItems((cur) => [...cur, { ...t, id }]);
    return id;
  }, []);
  const update = React.useCallback((id: number, patch: Partial<ToastInput>) => {
    if (isOfflineRefusal(patch)) {
      if (offlineId.current !== null && offlineId.current !== id) {
        setItems((cur) => cur.filter((x) => x.id !== id));
        return;
      }
      offlineId.current = id;
      setItems((cur) => cur.map((x) => (x.id === id ? { ...OFFLINE_TOAST, id } : x)));
      return;
    }
    setItems((cur) => cur.map((x) => (x.id === id ? { ...x, ...patch, id } : x)));
  }, []);
  const dismiss = React.useCallback((id: number) => {
    if (offlineId.current === id) offlineId.current = null;
    setItems((cur) => cur.filter((x) => x.id !== id));
  }, []);
  const value = React.useMemo(() => ({ toast, update, dismiss }), [toast, update, dismiss]);
  const viewportRef = React.useRef<HTMLOListElement>(null);
  useLiftAboveBars(viewportRef, items.length > 0);
  return (
    <Ctx.Provider value={value}>
      <ToastPrimitive.Provider swipeDirection="right">
        {children}
        {items.map((t) => {
          const Icon =
            t.kind === "success"
              ? CheckCircle2
              : t.kind === "warning"
                ? AlertTriangle
                : t.kind === "error"
                  ? AlertCircle
                  : Bell;
          const badgeTone =
            t.kind === "success"
              ? "bg-[var(--sw-ok-bg,hsl(var(--success)/0.14))] text-[var(--sw-ok-fg,hsl(var(--success)))]"
              : t.kind === "warning"
                ? "bg-[var(--sw-note-bg,hsl(var(--warning)/0.16))] text-[var(--sw-note-fg,hsl(var(--warning)))]"
                : t.kind === "error"
                  ? "bg-[var(--sw-err-bg,hsl(var(--destructive)/0.14))] text-[var(--sw-err-fg,hsl(var(--destructive)))]"
                  : "bg-[var(--sw-tint,hsl(var(--accent)))] text-[var(--sw-link,hsl(var(--primary)))]";
          return (
            <ToastPrimitive.Root
              key={t.id}
              duration={t.duration ?? 4500}
              onOpenChange={(open) => {
                if (open) return;
                if (offlineId.current === t.id) offlineId.current = null;
                setItems((cur) => cur.filter((x) => x.id !== t.id));
                t.onClose?.();
              }}
              className={cn(
                "group pointer-events-auto relative flex w-full items-center gap-3 overflow-hidden rounded-[16px] border border-[var(--sw-line,hsl(var(--border)))] bg-[var(--sw-bg,hsl(var(--popover)))] px-3.5 py-3 text-[var(--sw-fg,hsl(var(--popover-foreground)))] shadow-[0_12px_32px_rgba(43,29,20,0.16),0_2px_6px_rgba(43,29,20,0.08)]",
                "data-[state=open]:animate-fade-in",
              )}
            >
              <span
                aria-hidden
                className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full", badgeTone)}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
              </span>
              <div data-toast-body="" className="grid min-w-0 flex-1 gap-0.5">
                <ToastPrimitive.Title className="truncate text-[14px] font-semibold leading-snug">
                  {t.title}
                </ToastPrimitive.Title>
                {t.description && (
                  <ToastPrimitive.Description
                    data-toast-desc=""
                    className="line-clamp-2 text-[13px] leading-snug text-[var(--sw-muted,hsl(var(--muted-foreground)))]"
                  >
                    {t.description}
                  </ToastPrimitive.Description>
                )}
              </div>
              {t.secondary ? (
                <ToastPrimitive.Action
                  altText={t.secondary.label}
                  onClick={t.secondary.onClick}
                  className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--sw-line-strong,hsl(var(--border)))] bg-[image:var(--sw-btn-grey)] px-3 text-[13px] font-semibold text-[var(--sw-fg,hsl(var(--foreground)))] shadow-[var(--sw-btn-shadow-grey)] transition-[transform,filter] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t.secondary.label}
                </ToastPrimitive.Action>
              ) : null}
              {t.action ? (
                <ToastPrimitive.Action
                  altText={t.action.label}
                  onClick={t.action.onClick}
                  className="inline-flex h-8 shrink-0 items-center rounded-full border border-[var(--sw-teal,hsl(var(--primary)))] bg-[image:var(--sw-btn-primary)] px-3 text-[13px] font-semibold text-white shadow-[var(--sw-btn-shadow-primary)] transition-[transform,filter] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t.action.label}
                </ToastPrimitive.Action>
              ) : null}
              <ToastPrimitive.Close
                aria-label="Dismiss"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--sw-muted,hsl(var(--muted-foreground)))] transition-colors hover:bg-[var(--sw-bg-3,hsl(var(--accent)))] hover:text-[var(--sw-fg,hsl(var(--foreground)))]"
              >
                <X className="h-4 w-4" strokeWidth={2.2} />
              </ToastPrimitive.Close>
            </ToastPrimitive.Root>
          );
        })}
        <ToastPrimitive.Viewport ref={viewportRef} className="toast-viewport fixed bottom-0 right-0 z-[100] flex max-h-dvh w-full flex-col-reverse gap-2 p-4 sm:bottom-4 sm:right-4 sm:max-w-sm" />
      </ToastPrimitive.Provider>
    </Ctx.Provider>
  );
}

/**
 * While a toast is open, keep it clear of the bars at the bottom of the
 * screen that are marked `data-toast-above` — the tab bar and a screen's
 * sticky main button (Cookpool SM-15) — on scroll, resize, and as the page
 * changes under it. Only fixed and sticky bars count: a button in the flow
 * is part of the page. With nothing in the way the CSS place stands.
 */
function useLiftAboveBars(ref: React.RefObject<HTMLOListElement | null>, open: boolean): void {
  React.useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      el.style.removeProperty("bottom");
      const style = getComputedStyle(el);
      const padding = parseFloat(style.paddingBottom) || 0;
      const obstacles = [...document.querySelectorAll<HTMLElement>(`[${TOAST_ABOVE_ATTR}]`)]
        .filter((bar) => {
          const position = getComputedStyle(bar).position;
          return position === "fixed" || position === "sticky";
        })
        .map((bar) => bar.getBoundingClientRect());
      const lift = toastLift({
        viewportHeight: window.innerHeight,
        baseBottom: parseFloat(style.bottom) || 0,
        padding,
        toastHeight: el.getBoundingClientRect().height - padding * 2,
        obstacles,
      });
      if (lift !== null) el.style.bottom = `${lift}px`;
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // A navigation or a sheet can change the page under an open toast.
    const timer = window.setInterval(schedule, 400);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.clearInterval(timer);
      if (frame) window.cancelAnimationFrame(frame);
      el.style.removeProperty("bottom");
    };
  }, [ref, open]);
}
