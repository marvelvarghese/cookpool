"use client";

import * as React from "react";
import { CookingPot, X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * SplitEco design primitives adapted to Cookpool's Tamarind palette (TSK-5).
 * Every button, pill, input, geometric avatar, group cover, and modal follows
 * SplitEco's crisp hairline, iOS 13/15/17 semibold scale, and Bootstrap/iOS
 * modal grammar while reading exclusively from Cookpool's Tamarind CSS tokens.
 */

export const SW_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-[8px] border px-3.5 py-[7px] text-[15px] font-semibold leading-5 transition-[transform,filter,box-shadow,background-color] duration-150 hover:brightness-[1.03] active:translate-y-[1.5px] disabled:opacity-60 disabled:active:translate-y-0";

export const SW_BTN_PRIMARY =
  "border-[var(--sw-teal)] bg-[image:var(--sw-btn-primary)] text-white shadow-[var(--sw-btn-shadow-primary)] active:shadow-[var(--sw-btn-shadow-primary-active)]";
export const SW_BTN_ORANGE =
  "border-[var(--sw-orange)] bg-[image:var(--sw-btn-orange)] text-white shadow-[var(--sw-btn-shadow-orange)] active:shadow-[var(--sw-btn-shadow-primary-active)]";
export const SW_BTN_GREY =
  "border-[var(--sw-line-strong)] bg-[image:var(--sw-btn-grey)] text-[var(--sw-fg)] font-semibold shadow-[var(--sw-btn-shadow-grey)] active:shadow-[var(--sw-btn-shadow-grey-active)]";

/** Inline bordered pill button ("Paid by [you]"). */
export const SW_PILL =
  "mx-0.5 inline-flex items-center rounded-full border border-[var(--sw-line-strong)] bg-[image:var(--sw-btn-grey)] px-2.5 py-[1px] text-[15px] font-semibold text-[var(--sw-link)] shadow-[var(--sw-btn-shadow-grey)] transition-[transform,filter] active:translate-y-[1px] active:shadow-[var(--sw-btn-shadow-grey-active)]";

/** Underlined, borderless SplitEco text input. */
export const SW_INPUT =
  "w-full border-0 border-b border-dashed border-[var(--sw-line-strong)] bg-transparent px-0.5 py-1 text-[var(--sw-fg)] outline-none placeholder:text-[var(--sw-muted)] focus:border-solid focus:border-[var(--sw-teal)]";

/** Round, calm tactile 3D icon button used in phone headers (search, back, settings, basket). */
export const ROUND_BTN =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--sw-line)] bg-[image:var(--sw-btn-grey)] text-[var(--sw-fg)] shadow-[var(--sw-btn-shadow-grey)] transition-[transform,filter,box-shadow] duration-150 hover:brightness-[1.02] active:translate-y-[1.5px] active:shadow-[var(--sw-btn-shadow-grey-active)]";

/** Raised calm tactile 3D pill button used in headers ("Start kitchen", "To buy"). */
export const PILL_BTN =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--sw-line)] bg-[image:var(--sw-btn-grey)] px-3.5 text-[14px] font-semibold text-[var(--sw-fg)] shadow-[var(--sw-btn-shadow-grey)] transition-[transform,filter,box-shadow] duration-150 hover:brightness-[1.02] active:translate-y-[1.5px] active:shadow-[var(--sw-btn-shadow-grey-active)]";

// ── Deterministic geometric patterns (avatars & group covers, from SplitEco kit) ──

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? Number.parseInt(m[1]!, 16) : 0x8a4b2a;
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amt > 0 ? (255 - v) * amt : v * amt))));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

const TAMARIND_AVATAR_PALETTE = [
  "#8A4B2A", // Tamarind primary
  "#2F7D57", // Herb green
  "#C9772E", // Warm spice
  "#6B4FBB", // Plum
  "#0F766E", // Deep teal
  "#3D5A80", // Slate blue
  "#B4365A", // Berry
];

export function avatarColorFor(seed: string, me = false): string {
  if (me) return "#8A4B2A";
  return TAMARIND_AVATAR_PALETTE[hash(seed) % TAMARIND_AVATAR_PALETTE.length]!;
}

function waveBands(seed: string) {
  const h = hash(seed);
  const band = (y: number, amp: number, up: boolean) => {
    const a = up ? -amp : amp;
    return `M0 ${y} Q25 ${y + a} 50 ${y} T100 ${y} V100 H0 Z`;
  };
  const y1 = 38 + (h % 14);
  const y2 = y1 + 20 + ((h >>> 8) % 10);
  const amp1 = 10 + ((h >>> 14) % 12);
  const amp2 = 8 + ((h >>> 19) % 10);
  return {
    upper: band(y1, amp1, ((h >>> 24) & 1) === 0),
    lower: band(y2, amp2, ((h >>> 25) & 1) === 0),
  };
}

function patternPolys(seed: string, base: string, w: number, h: number) {
  const r = hash(seed);
  const pick = (k: number) => ((r >>> (k * 3)) & 7) / 7;
  const shades = [shade(base, 0.4), shade(base, -0.35), shade(base, 0.18), shade(base, -0.55)];
  const pts = [
    [
      [0, pick(0) * h],
      [w, pick(1) * h * 0.6],
      [w * pick(2), h],
    ],
    [
      [w * pick(3), 0],
      [w, 0],
      [w, h * (0.4 + pick(4) * 0.6)],
    ],
    [
      [0, h],
      [w * (0.3 + pick(5) * 0.5), h * pick(6)],
      [w * pick(7) * 0.5, 0],
    ],
  ];
  return pts.map((p, i) => ({
    d: p.map((xy) => xy.join(",")).join(" "),
    fill: shades[(i + (r & 3)) % shades.length]!,
  }));
}

/** SplitEco wave-band circular avatar in Cookpool's Tamarind palette. */
export function PatternAvatar({
  seed,
  color,
  me = false,
  size = 36,
  className,
  label,
  initial,
}: {
  seed: string;
  color?: string | undefined;
  me?: boolean | undefined;
  size?: number | undefined;
  className?: string | undefined;
  label?: string | undefined;
  initial?: string | undefined;
}) {
  const base = color ?? avatarColorFor(seed, me);
  const w = waveBands(seed);
  const cid = `cpw${hash(seed)}`;
  const letter = (initial ?? seed.trim().charAt(0)).toUpperCase();
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full", className)}
      style={{ width: size, height: size }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0 h-full w-full">
        <clipPath id={cid}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
        <g clipPath={`url(#${cid})`}>
          <rect width="100" height="100" fill={base} />
          <path d={w.upper} fill={shade(base, 0.3)} />
          <path d={w.lower} fill={shade(base, -0.3)} />
        </g>
      </svg>
      {letter ? (
        <span
          className="relative font-semibold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
          style={{ fontSize: Math.max(11, Math.round(size * 0.42)) }}
        >
          {letter}
        </span>
      ) : null}
    </span>
  );
}

/** Full-bleed geometric cover for a group/kitchen page (SplitEco PatternCover). */
export function PatternCover({
  seed,
  color,
  className,
}: {
  seed: string;
  color?: string;
  className?: string;
}) {
  const base = color ?? avatarColorFor(seed);
  const polys = patternPolys(seed, base, 400, 140);
  const gid = `cpc${hash(seed)}`;
  return (
    <svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" className={cn("h-full w-full", className)} aria-hidden>
      <rect width="400" height="140" fill={shade(base, -0.2)} />
      {polys.map((p, i) => (
        <polygon key={i} points={p.d} fill={p.fill} opacity={0.55} />
      ))}
      <rect width="400" height="140" fill={`url(#${gid})`} />
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Cookpool mark styled with SplitEco's crisp rounded-square badge geometry. */
export function CookpoolBrandMark({ size = 28, inverse = false }: { size?: number; inverse?: boolean }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, borderRadius: Math.max(4, Math.round(size * 0.22)) }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        inverse ? "bg-white/20 text-white" : "bg-[var(--sw-teal)] text-white",
      )}
    >
      <CookingPot style={{ width: Math.round(size * 0.6), height: Math.round(size * 0.6) }} strokeWidth={2.2} />
    </span>
  );
}

/** SplitEco modal dialog: Tamarind title bar, crisp white body, subtle footer. */
export function SwModal({
  open,
  onClose,
  title,
  width = 420,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[75] overflow-y-auto text-[var(--sw-fg)]">
      <div onClick={onClose} className="fixed inset-0 bg-black/50" />
      <div className="pointer-events-none relative flex min-h-full items-start justify-center sm:px-4 sm:pt-[8vh]">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          style={{ width: `min(100vw, ${width}px)` }}
          className="pointer-events-auto flex min-h-dvh w-full flex-col overflow-hidden bg-[var(--sw-bg)] shadow-[0_3px_10px_rgba(0,0,0,0.3)] max-sm:!w-full sm:min-h-0 sm:rounded-[6px] sm:border sm:border-black/25"
        >
          <div className="flex items-center justify-between bg-[var(--sw-teal)] px-4 py-[10px] pt-[max(10px,env(safe-area-inset-top))] text-white">
            <h3 className="text-[18px] font-semibold leading-6">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded p-1 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5 stroke-[2.5]" />
            </button>
          </div>
          <div className="flex-1 p-4">{children}</div>
          {footer ? (
            <div className="flex justify-end gap-2 border-t border-[var(--sw-line)] bg-[var(--sw-bg-2)] px-4 py-3">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
