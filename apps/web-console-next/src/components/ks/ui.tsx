"use client";

import * as React from "react";
import {
  Check,
  Coffee,
  Croissant,
  Droplet,
  Drumstick,
  Egg,
  Fish,
  Leaf,
  Milk,
  Minus,
  Package,
  Plus,
  Sandwich,
  Search,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { avatarTone, initialsOf } from "./avatar";
import { getItemIcon, type KsItemIconName } from "./item-icon";

/**
 * The Shared Kitchen kit (cookpool-shared-kitchen KS-2): the prototype's pieces as React
 * components, light and dark (`ks-dark:`, the Appearance setting). parity-inventory.md §1 is
 * the source for every class here.
 */

// ── Screen ────────────────────────────────────────────────────────

/** A screen's root: the canvas gradient, the KS fonts, and the 0.26s screen-enter rise. */
export function KsScreen({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div data-ks="screen" className={cn("ks-root cookpool-canvas -mx-[var(--cp-gutter,0px)] flex min-h-[calc(100dvh-8rem)] flex-col md:mx-0", className)}>
      {children}
    </div>
  );
}

/**
 * A tab's header (KS-12/13). Inside a `KsTabScreen` it sits above the scroller and never moves.
 */
export function KsStickyHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div data-ks="sticky-header" className={cn("relative z-10 shrink-0", className)}>
      {children}
    </div>
  );
}

/**
 * A tab root laid out like Paytrol's native screens (KS-13): pinned to the viewport so the page itself
 * never scrolls or bounces, a solid strip under the iPhone status bar (no content blurs behind it), the
 * header (`KsStickyHeader` children) fixed on top, and only the rest scrolling in its own box, under the
 * translucent tab bar. From md up it is an ordinary column in the desktop frame.
 */
export function KsTabScreen({ children, className }: { children: React.ReactNode; className?: string }) {
  const parts = React.Children.toArray(children);
  const isHeader = (c: React.ReactNode) => React.isValidElement(c) && c.type === KsStickyHeader;
  return (
    <div
      data-ks="tab-screen"
      className={cn(
        "ks-root cookpool-canvas fixed inset-0 z-[5] flex flex-col overflow-hidden pt-[env(safe-area-inset-top)]",
        "md:static md:inset-auto md:z-auto md:-mx-0 md:min-h-[calc(100dvh-8rem)] md:overflow-visible md:pt-0",
        className,
      )}
    >
      {parts.filter(isHeader)}
      <div
        data-ks="tab-scroller"
        className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-[calc(max(10px,env(safe-area-inset-bottom))+64px)] [-webkit-overflow-scrolling:touch] md:overflow-visible md:pb-0"
      >
        {parts.filter((c) => !isHeader(c))}
      </div>
    </div>
  );
}

/** A screen's title block (prototype: 26px display bold title, xs slate subline, optional badge and action). */
export function KsScreenHeader({
  title,
  subtitle,
  badge,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="font-ks-display text-[26px] font-bold leading-tight text-[#2B2118] ks-dark:text-white">{title}</h1>
          {badge}
        </div>
        {subtitle ? <p className="text-xs text-slate-500 ks-dark:text-slate-400">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** The Warm Mud & Clay status badge beside a title ("Auto-Synced"). */
export function KsBadge({ children, tone = "emerald", className }: { children: React.ReactNode; tone?: "emerald" | "amber" | "rose" | "slate"; className?: string }) {
  const tones = {
    emerald: "bg-[#EDE0D4] text-[#6F4E37] ks-dark:bg-[#9C6644]/20 ks-dark:text-[#C89F7B]",
    amber: "bg-amber-100 text-amber-800",
    rose: "bg-rose-100 text-rose-700 ks-dark:bg-rose-500/20 ks-dark:text-rose-400",
    slate: "bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
  } as const;
  return <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-bold", tones[tone], className)}>{children}</span>;
}

/** The style for the n-th staggered row (`.stagger-item` reads `--i`: 28ms each). */
export function ksStagger(i: number): React.CSSProperties {
  return { ["--i" as string]: i } as React.CSSProperties;
}

/** A row that rises in after the ones above it (`.stagger-item`, `--i` = index). */
export function KsStagger({
  i,
  as: Tag = "div",
  className,
  children,
  ...rest
}: { i: number; as?: React.ElementType; className?: string; children?: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag {...rest} className={cn("stagger-item", className)} style={{ ...ksStagger(i), ...(rest.style ?? {}) }}>
      {children}
    </Tag>
  );
}

// ── Surfaces ──────────────────────────────────────────────────────

/** The glass card (`.glass-card rounded-2xl`). */
export function KsGlassCard({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cn("glass-card rounded-2xl", className)}>
      {children}
    </div>
  );
}

/** The plain white list panel (white / #1C1612, slate-200/80 border, rounded-2xl). */
export const KS_SURFACE = "bg-white ks-dark:bg-[#1C1612] border border-slate-200/80 ks-dark:border-white/10";

/** The 1px Warm Mud separator between sticky header and full-height white list. */
export function KsMudSeparator({ className }: { className?: string }) {
  return <div aria-hidden className={cn("h-px w-full shrink-0 bg-[#4A3728]/10 shadow-[0_-2px_8px_rgba(74,55,40,0.05)] ks-dark:bg-white/10", className)} />;
}

// ── Buttons ───────────────────────────────────────────────────────

export type KsButtonVariant = "primary" | "secondary" | "ghost" | "emerald" | "danger";

const BUTTON_VARIANTS: Record<KsButtonVariant, string> = {
  primary: "bg-[#4A3728] text-white shadow-md ks-dark:bg-[#9C6644] ks-dark:text-slate-950",
  secondary: "bg-white border border-slate-200 text-[#3D2C1E] shadow-sm ks-dark:bg-white/10 ks-dark:border-white/10 ks-dark:text-white",
  ghost: "bg-slate-100 text-[#3D2C1E] ks-dark:bg-white/10 ks-dark:text-white",
  emerald: "bg-[#8C6239] text-white shadow-md ks-dark:bg-[#9C6644] ks-dark:text-slate-950",
  danger: "bg-rose-50 text-rose-600 ks-dark:bg-rose-500/15 ks-dark:text-rose-400",
};

export function ksButtonClass(variant: KsButtonVariant = "primary", className?: string): string {
  return cn(
    "pressable inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:pointer-events-none disabled:opacity-50",
    BUTTON_VARIANTS[variant],
    className,
  );
}

/** Anything tappable with the prototype's press (scale .96). */
export const KsPressable = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(function KsPressable(
  { className, type = "button", ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={cn("pressable", className)} {...rest} />;
});

export const KsButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: KsButtonVariant }
>(function KsButton({ variant = "primary", className, type = "button", ...rest }, ref) {
  return <button ref={ref} type={type} className={ksButtonClass(variant, className)} {...rest} />;
});

// ── Choosers ──────────────────────────────────────────────────────

export interface KsSegmentedOption<T extends string> {
  id: T;
  label: React.ReactNode;
  /** The option's own active look (e.g. Settings' Light navy / Dark emerald); default the white pill. */
  activeClassName?: string;
}

/** The segmented control (slate-100 track, white active pill; dark white/10 and #1E293B). */
export function KsSegmented<T extends string>({
  options,
  value,
  onChange,
  className,
  label,
}: {
  options: readonly KsSegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("grid gap-1.5 rounded-xl bg-[#4A3728]/5 p-1 ks-dark:bg-white/10", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "pressable rounded-lg py-2 text-xs font-bold transition",
              on
                ? (o.activeClassName ?? "bg-white text-[#2B2118] shadow-sm ks-dark:bg-[#3A2B20] ks-dark:text-white")
                : "text-slate-500 ks-dark:text-slate-400",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A filter chip (active clay #8C6239; or `primary` espresso #4A3728). */
export function KsChip({
  active,
  activeTone = "emerald",
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; activeTone?: "emerald" | "primary" }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...rest}
      className={cn(
        "pressable shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
        active
          ? activeTone === "primary"
            ? "bg-[#4A3728] text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
            : "bg-[#8C6239] text-white"
          : "border border-slate-200/70 bg-white text-slate-600 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-slate-300",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The square check (clay #8C6239 filled with a white check; slate-300 outline when off). */
export function KsCheckbox({ checked, size = "md", className }: { checked: boolean; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center border-2 transition",
        size === "sm" ? "h-5 w-5 rounded-md" : "h-6 w-6 rounded-lg",
        checked ? "border-[#8C6239] bg-[#8C6239] text-white" : "border-slate-300 ks-dark:border-white/25",
        className,
      )}
    >
      {checked ? <Check className={cn(size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")} strokeWidth={3} /> : null}
    </span>
  );
}

/** The search field with its leading glass and, when there is text, a clear (x) button. */
export function KsSearch({
  value,
  onChange,
  placeholder,
  className,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm ks-dark:border-white/10 ks-dark:bg-white/5",
        className,
      )}
    >
      <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <input
        type="search"
        value={value}
        aria-label={label ?? placeholder}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 ks-dark:text-white [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="pressable flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600 ks-dark:bg-white/15 ks-dark:text-slate-200"
        >
          <X className="h-3 w-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/** − value + (prototype's w-8 rounded-lg bordered steps; `size="sm"` is the w-6 rounded-md one). */
export function KsStepper({
  value,
  onChange,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  size = "md",
  format,
  className,
  label,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  size?: "sm" | "md";
  format?: (value: number) => React.ReactNode;
  className?: string;
  label?: string;
}) {
  const btn = cn(
    "pressable flex items-center justify-center border border-slate-200 bg-white font-bold disabled:opacity-40 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white",
    size === "sm" ? "h-6 w-6 rounded-md text-xs" : "h-8 w-8 rounded-lg text-sm",
  );
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 1000) / 1000));
  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-2", className)}>
      <button type="button" aria-label="Decrease" disabled={value <= min} className={btn} onClick={() => onChange(clamp(value - step))}>
        <Minus className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      </button>
      <span className="min-w-[2ch] text-center text-sm font-bold tabular-nums" aria-live="polite">
        {format ? format(value) : value}
      </span>
      <button type="button" aria-label="Increase" disabled={value >= max} className={btn} onClick={() => onChange(clamp(value + step))}>
        <Plus className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      </button>
    </div>
  );
}

// ── People and items ──────────────────────────────────────────────

/** A member's round avatar: initials, coloured by the member's index (0 = you). */
export function KsAvatar({
  name,
  index,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  index: number | null | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = { sm: "h-7 w-7 text-[10px]", md: "h-9 w-9 text-xs", lg: "h-10 w-10 text-sm" } as const;
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold", sizes[size], avatarTone(index), className)}
    >
      {name ? initialsOf(name) : "?"}
    </span>
  );
}

export const KS_ITEM_ICONS: Record<KsItemIconName, LucideIcon> = {
  milk: Milk,
  egg: Egg,
  droplet: Droplet,
  coffee: Coffee,
  fish: Fish,
  drumstick: Drumstick,
  wheat: Wheat,
  croissant: Croissant,
  sandwich: Sandwich,
  leaf: Leaf,
  package: Package,
};

/** An item's tinted icon tile (w-9 h-9 rounded-xl by default), from `getItemIcon`. */
export function KsItemIcon({ name, category, className }: { name: string; category?: string | null; className?: string }) {
  const spec = getItemIcon(name, category);
  const Icon = KS_ITEM_ICONS[spec.icon];
  return (
    <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", spec.tone, className)}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}
