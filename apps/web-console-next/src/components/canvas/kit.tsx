"use client";

/**
 * cookpool-canvas CV-2: the canvas kit. Every piece the Claude Design
 * canvas's boards repeat, once: a screen composes these and adds no styles of
 * its own. The motion lives in canvas.css, loaded by the kitchen layout. Tamarind tokens only (no raw colours); radius 16 / 22 / 28;
 * spacing 4·8·12·16·20·28; targets ≥ 44px; amounts tabular, colour + word.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { FoodIcon } from "../kitchen/food-icon-ui";
import type { FoodIconName } from "../kitchen/food-icons";
import { useMinWidth } from "../kitchen/use-min-width";
import { withSplitOpen } from "./split";
import { useDragToClose } from "./drag-close";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/**
 * Puts what floats over the page (sheets, panels, morphs, the tray, the toast, the + menu) on
 * <body> once mounted, so no transformed or clipped ancestor can trap a `position: fixed`.
 * The server and the first client render draw it in place (closed, hidden), so hydration matches.
 */
export function CanvasPortal({ children }: { children?: React.ReactNode }) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : <>{children}</>;
}

/**
 * A layer (a morph, a sheet, a panel) is one step of Back: opening it adds a history entry, so
 * the phone's back gesture or the browser's Back closes it instead of leaving the screen; closing
 * it any other way takes that entry off again. Next's own state is kept on the entry, so the
 * router sees the same page. Nested layers close one at a time.
 */
export function useLayerBack(open: boolean, close: (() => void) | undefined): void {
  const closeRef = React.useRef(close);
  closeRef.current = close;
  React.useEffect(() => {
    if (!open || !closeRef.current || typeof window === "undefined") return;
    const id = Math.random().toString(36).slice(2);
    window.history.pushState({ ...(window.history.state ?? {}), cvLayer: id }, "");
    let popped = false;
    const onPop = () => {
      if ((window.history.state as { cvLayer?: string } | null)?.cvLayer === id) return;
      popped = true;
      closeRef.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && (window.history.state as { cvLayer?: string } | null)?.cvLayer === id) window.history.back();
    };
  }, [open]);
}

/** The screen: cream ground, 20px gutters, its children rising in a stagger. */
export function CanvasScreen({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <main data-cv="screen" className={cx("cv-rise mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-4 bg-background px-5 pb-36 pt-3 text-foreground", className)}>
      {children}
    </main>
  );
}

/** A screen's header: a back button, the title (28 bold), and one trailing action. */
export function CanvasHeader({ title, back, trailing }: { title: React.ReactNode; back?: string; trailing?: React.ReactNode }) {
  return (
    <header data-cv="header" className="flex min-h-[52px] items-center gap-3">
      {back ? <CanvasBack href={back} /> : null}
      <h1 className="min-w-0 flex-1 truncate text-[28px] font-bold leading-tight">{title}</h1>
      {trailing}
    </header>
  );
}

/** The round back button. */
export function CanvasBack({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <Link href={href} aria-label={label} data-cv="back" className="cv-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card shadow-[var(--cp-shadow-card)]">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </Link>
  );
}

/** The white card: no border, radius 24, a soft shadow. */
export function CanvasCard({ children, className, as: Tag = "section" }: { children: React.ReactNode; className?: string; as?: "section" | "div" }) {
  return <Tag data-cv="card" className={cx("rounded-[24px] bg-card p-4 shadow-[var(--cp-shadow-card)]", className)}>{children}</Tag>;
}

/** A row's title and its line under it, as the boards draw them (15/700 over 12/600). */
export const CV_ROW_TITLE = "text-[15px] font-bold";
export const CV_ROW_SUB = "text-[12px] font-semibold";
/** A pushed screen's title beside its round Back (the Inbox board: 24/800), and its quiet text action (13/800). */
export const CV_SCREEN_TITLE = "min-w-0 flex-1 truncate text-[24px] font-extrabold";
export const CV_TEXT_ACTION = "cv-press min-h-11 shrink-0 text-[13px] font-extrabold text-primary disabled:opacity-40";
/** A row's one button (the Inbox board: 38 high, radius 13, 13/800): the main one brown, a quiet one on the cream. */
export function cvRowButton(main: boolean): string {
  return cx("cv-press inline-flex h-[38px] shrink-0 items-center justify-center whitespace-nowrap rounded-[13px] px-3.5 text-[13px] font-extrabold", main ? "bg-primary text-primary-foreground" : "bg-background text-foreground");
}
/** A small caps-written group label over a card ("TODAY", "EARLIER"): 12/800, muted. */
export const CV_LABEL = "mx-1 mt-1 text-[12px] font-extrabold text-muted-foreground";

/** A section heading as the boards draw it (18, extra bold): for screens that keep their own section markup. */
export const CV_HEADING = "text-[18px] font-extrabold";

/** A section's small heading inside a screen. */
export function CanvasSection({ title, action, children }: { title: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section data-cv="section" className="flex flex-col gap-2">
      <div className="flex items-center justify-between"><h2 className="text-[18px] font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export type Tone = "get" | "owe" | "plain";
const TONE: Record<Tone, string> = { get: "text-[hsl(var(--cp-owed))]", owe: "text-[hsl(var(--cp-owe))]", plain: "text-foreground" };

/** A row (people, groups, items): leading tile, title and caption, and a trailing amount with its word. */
export function CanvasRow({ leading, title, caption, amount, word, tone = "plain", href, onClick }: {
  leading?: React.ReactNode; title: React.ReactNode; caption?: React.ReactNode; amount?: React.ReactNode; word?: string; tone?: Tone; href?: string; onClick?: () => void;
}) {
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1 text-left"><span className="block truncate font-semibold">{title}</span>{caption ? <span className="block truncate text-[13px] text-muted-foreground">{caption}</span> : null}</span>
      {amount !== undefined ? <span className={cx("cv-num text-right font-semibold", TONE[tone])}>{amount}{word ? <span className="block text-[12px] font-normal">{word}</span> : null}</span> : null}
    </>
  );
  const cls = "cv-press flex min-h-16 w-full items-center gap-3.5 rounded-[24px] bg-card px-4 py-2";
  if (href) return <Link href={href} data-cv="row" className={cls}>{body}</Link>;
  if (onClick) return <button type="button" data-cv="row" onClick={onClick} className={cls}>{body}</button>;
  return <div data-cv="row" className={cls}>{body}</div>;
}

/** A food icon on its tint tile (default 44). */
export function CanvasFoodTile({ name, size = 44 }: { name: FoodIconName; size?: number }) {
  return <FoodIcon name={name} tile={size} size={Math.round(size * 0.62)} />;
}

/** A face: initials on a round tile. */
export function CanvasFace({ name, size = 44, me = false }: { name: string; size?: number; me?: boolean }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span data-cv="face" aria-hidden="true" style={{ width: size, height: size }} className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", me ? "bg-[hsl(var(--cp-face-me))] text-[hsl(var(--cp-face-me-ink))]" : "bg-[hsl(var(--cp-accent-tint))] text-[hsl(var(--cp-accent-text))]")}>
      {initial}
    </span>
  );
}

/** Buttons: primary (filled), quiet (white), chip (tint). 54 / 54 / 40 tall. */
export function CanvasButton({ kind = "primary", children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "quiet" | "chip" }) {
  const k = {
    primary: "h-[54px] rounded-[18px] bg-primary px-6 text-[16px] text-primary-foreground",
    quiet: "h-[54px] rounded-[18px] bg-card px-6 text-[16px] text-foreground shadow-[var(--cp-shadow-card)]",
    chip: "h-10 rounded-[20px] bg-[hsl(var(--cp-accent-tint))] px-4 text-[14px] text-[hsl(var(--cp-accent-text))]",
  }[kind];
  return <button type="button" data-cv={`button-${kind}`} className={cx("cv-press inline-flex items-center justify-center gap-2 font-semibold disabled:opacity-50", k, className)} {...rest}>{children}</button>;
}

/** The segmented switch (People | Groups): a pill that slides under the chosen one. */
export function CanvasSegmented<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ value: T; label: string }>; value: T; onChange: (v: T) => void }) {
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} data-cv="segmented" className="relative flex h-11 rounded-[22px] bg-[hsl(var(--cp-line))] p-1">
      <span aria-hidden="true" className="cv-seg-pill absolute bottom-1 top-1 rounded-[18px] bg-card shadow-[var(--cp-shadow-card)]" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)} className={cx("relative z-[1] flex-1 text-[14px] font-semibold", o.value === value ? "text-foreground" : "text-muted-foreground")}>{o.label}</button>
      ))}
    </div>
  );
}

/** The unit switch (g | kg | katori …): small chips in one row. */
export function CanvasUnitSwitch({ units, value, onChange }: { units: readonly string[]; value: string; onChange: (u: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Unit" data-cv="unit-switch" className="flex flex-wrap justify-center gap-2">
      {units.map((u) => (
        <button key={u} type="button" role="radio" aria-checked={u === value} onClick={() => onChange(u)} className={cx("cv-press h-10 min-w-11 rounded-[20px] px-4 text-[14px] font-semibold", u === value ? "bg-primary text-primary-foreground" : "bg-[hsl(var(--cp-line))] text-foreground")}>{u}</button>
      ))}
    </div>
  );
}

/** The stepper: − number +. `big` is the amount sheet's (56px keys, 44px number). */
export function CanvasStepper({ value, onChange, step = 1, min = 0, max, label, big = false, format = (n: number) => String(n) }: {
  value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; label: string; big?: boolean; format?: (n: number) => string;
}) {
  const clamp = (n: number) => Math.max(min, max === undefined ? n : Math.min(max, n));
  const key = big ? "h-14 w-14 rounded-full text-[26px]" : "h-11 w-11 rounded-full text-[20px]";
  return (
    <div role="group" aria-label={label} data-cv={big ? "stepper-big" : "stepper"} className="flex items-center justify-between gap-3">
      <button type="button" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(clamp(value - step))} className={cx("cv-press bg-[hsl(var(--cp-line))] font-semibold disabled:opacity-40", key)}>−</button>
      <span aria-live="polite" className={cx("cv-num text-center font-bold", big ? "text-[44px] tracking-[-0.03em]" : "text-[18px]")}>{format(value)}</span>
      <button type="button" aria-label={`More ${label}`} disabled={max !== undefined && value >= max} onClick={() => onChange(clamp(value + step))} className={cx("cv-press bg-primary font-semibold text-primary-foreground disabled:opacity-40", key)}>+</button>
    </div>
  );
}

/** The toggle (Simplify debts …). */
export function CanvasToggle({ checked, onChange, label, busy = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; busy?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-busy={busy || undefined} data-cv="toggle" onClick={() => { if (!busy) onChange(!checked); }} className={cx("relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-300", checked ? "bg-primary" : "bg-[hsl(var(--input))]")}>
      <span aria-hidden="true" className={cx("absolute top-1 h-6 w-6 rounded-full bg-card shadow transition-[left] duration-500 ease-[cubic-bezier(.3,1.25,.5,1)]", checked ? "left-[24px]" : "left-1")} />
    </button>
  );
}

/** Radio rows (How to split, Paid by): one row per choice, a dot on the chosen one. */
export function CanvasRadioRows<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ value: T; label: string; caption?: string; leading?: React.ReactNode }>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} data-cv="radio-rows" className="flex flex-col gap-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)} className="cv-press flex min-h-14 items-center gap-3 rounded-[18px] px-2 text-left">
          {o.leading}
          <span className="min-w-0 flex-1"><span className="block font-semibold">{o.label}</span>{o.caption ? <span className="block text-[13px] text-muted-foreground">{o.caption}</span> : null}</span>
          <span aria-hidden="true" className={cx("h-6 w-6 rounded-full", o.value === value ? "border-[7px] border-primary" : "border-2 border-[hsl(var(--input))]")} />
        </button>
      ))}
    </div>
  );
}

/**
 * The kitchen sheet's choice rows (CV-11, the Main board's How to split, Which
 * group?, Who paid?, Goes to): white rows, radius 18, a 42px tile (a glyph, a
 * face or an icon), the label (15, 800) and its line, and the ring with its dot.
 */
export function CanvasChoiceRows<T extends string>({ label, options, value, onChange }: {
  label: string; options: ReadonlyArray<{ value: T; label: string; caption?: string | undefined; leading?: React.ReactNode }>; value: T | null; onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} data-cv="choice-rows" className="flex flex-col gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)} className="cv-press flex min-h-[66px] items-center gap-3 rounded-[18px] bg-card px-3.5 py-3 text-left">
            {o.leading}
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold">{o.label}</span>{o.caption ? <span className="cv-num block text-[12px] font-semibold text-muted-foreground">{o.caption}</span> : null}</span>
            <span aria-hidden="true" className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_2px]", on ? "shadow-[hsl(var(--primary))]" : "shadow-[hsl(var(--cp-line))]")}>
              <span className={cx("h-3 w-3 rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(.3,1.4,.5,1)]", on ? "scale-100" : "scale-0")} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A choice row's tile: a glyph ("=", "₹") or an initial on the tint, 42px, radius 14. */
export function CanvasGlyph({ children }: { children: React.ReactNode }) {
  return <span aria-hidden="true" className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-[hsl(var(--cp-accent-tint))] text-[17px] font-extrabold text-primary">{children}</span>;
}

/**
 * The bill's rows card (CV-11, the board's In / Paid by / Split, Goes to / Paid
 * by): white, radius 22, rows 58px with a small caps label (12, 800), the value
 * (16, 800), an optional status and the chevron; a hairline between rows.
 */
export function CanvasPickRow({ label, value, status, statusTone = "plain", onClick, tall = false }: {
  label: string; value: React.ReactNode; status?: React.ReactNode | undefined; statusTone?: Tone; onClick?: (() => void) | undefined; tall?: boolean;
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1"><span className="block text-[12px] font-extrabold uppercase text-muted-foreground">{label}</span><span className="cv-num block truncate text-[16px] font-extrabold">{value}</span></span>
      {status ? <span className={cx("cv-num max-w-[150px] text-right text-[12px] font-bold", statusTone === "plain" ? "text-muted-foreground" : TONE[statusTone])}>{status}</span> : null}
      {onClick ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted-foreground"><path d="M9 6l6 6-6 6" /></svg> : null}
    </>
  );
  const cls = cx("flex w-full items-center gap-3 text-left [&+&]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]", tall ? "h-[62px]" : "h-[58px]");
  return onClick
    ? <button type="button" data-cv="pick-row" onClick={onClick} className={cx("cv-press", cls)}>{body}</button>
    : <div data-cv="pick-row" className={cls}>{body}</div>;
}

/**
 * The group page's rows card (CV-12, the Main board's GROUP rows): white,
 * radius 22, 4px 14px inside; its lines are 62px with a hairline between, a
 * 40px tile (radius 13), the title (15, 800) and its line (12, 600), and an
 * amount (14, 800). `CanvasLineBody` is a line's inside, for rows that wrap
 * it in their own control (a menu trigger, a link).
 */
export function CanvasRowsCard({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return <div data-cv="rows-card" className="rounded-[22px] bg-card px-3.5 py-1">{children}{footer}</div>;
}
export const CV_LINE = "flex min-h-[62px] w-full items-center gap-3 text-left";
/** A rows card's footer button ("See all", "+ Invite people"): 48px, 14/800, the primary colour, a hairline above. */
export const CV_CARD_FOOT = "cv-press flex h-12 w-full items-center justify-center text-[14px] font-extrabold text-primary shadow-[inset_0_1px_0_hsl(var(--cp-line))]";
export function CanvasLineBody({ leading, title, sub, amount, tone = "plain", struck = false }: {
  leading?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; amount?: React.ReactNode; tone?: Tone | "waste"; struck?: boolean;
}) {
  const ink = tone === "waste" ? "text-[hsl(var(--cp-expired))]" : TONE[tone];
  return (
    <>
      {leading}
      <span className="min-w-0 flex-1"><span className={cx("block truncate text-[15px] font-extrabold", struck && "text-muted-foreground line-through")}>{title}</span>{sub ? <span className="cv-num block truncate text-[12px] font-semibold text-muted-foreground">{sub}</span> : null}</span>
      {amount ? <span className={cx("cv-num shrink-0 text-[14px] font-extrabold", struck ? "text-muted-foreground line-through" : ink)}>{amount}</span> : null}
    </>
  );
}
/** A line's 40px tile: a food icon, or an initial on its tint. */
export function CanvasLineTile({ icon, initial }: { icon?: FoodIconName | null; initial?: string }) {
  if (icon) return <FoodIcon name={icon} tile={40} size={26} />;
  return <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[hsl(var(--cp-accent-tint))] text-[15px] font-extrabold text-[hsl(var(--cp-accent-text))]">{(initial ?? "?").charAt(0).toUpperCase()}</span>;
}

/**
 * You's grouped cards (CV-13, the Main board's YOU): a caps label (12, 800,
 * muted) over a white card (radius 22, 2px 14px inside) whose rows have a
 * hairline between them.
 */
export function CanvasGroupCard({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `cv-group-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} data-cv="group-card" className="cv-rise">
      <h2 id={id} className="mx-1 mb-2 text-[12px] font-extrabold uppercase text-muted-foreground">{title}</h2>
      <div className="rounded-[22px] bg-card px-3.5 py-0.5 [&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">{children}</div>
    </section>
  );
}
const CHEVRON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted-foreground"><path d="M9 6l6 6-6 6" /></svg>;
/**
 * A menu row (58px): a 34px icon tile (radius 11; `accent` the AI tint), the
 * label (15, 800), its value (13, 700, muted) and a chevron. A link with
 * `href`, else a button.
 */
export function CanvasMenuRow({ icon, label, value, href, onClick, accent = false }: {
  icon: React.ReactNode; label: string; value?: React.ReactNode; href?: string; onClick?: () => void; accent?: boolean;
}) {
  const body = (
    <>
      <span aria-hidden="true" className={cx("flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]", accent ? "bg-[hsl(var(--cp-herb-tint))] text-primary" : "bg-background text-foreground")}>{icon}</span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{label}</span>
      {value != null ? <span className="cv-num max-w-[45%] shrink-0 truncate text-[13px] font-bold text-muted-foreground">{value}</span> : null}
      {CHEVRON}
    </>
  );
  const cls = "cv-press flex h-[58px] w-full items-center gap-3 text-left";
  return href ? <Link href={href} data-cv="menu-row" className={cls}>{body}</Link> : <button type="button" data-cv="menu-row" onClick={onClick} className={cls}>{body}</button>;
}
/** A 18px line icon for a menu row, from one path. */
export function CanvasLineIcon({ d }: { d: string }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
/**
 * A switch row (min 58px): the whole row is the switch, its label (15, 800)
 * and line (12, 600), and the board's 48x30 track, green when on, the knob
 * sliding 18px with the overshoot.
 */
export function CanvasSwitchRow({ label, sub, checked, onChange, disabled = false, busy = false }: {
  label: string; sub?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; busy?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-busy={busy || undefined} disabled={disabled} data-cv="switch-row" onClick={() => onChange(!checked)} className={cx("cv-press flex min-h-[58px] w-full items-center gap-3 py-2 text-left", disabled && "opacity-[.45]")}>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-extrabold">{label}</span>{sub ? <span className="block text-[12px] font-semibold text-muted-foreground">{sub}</span> : null}</span>
      <span aria-hidden="true" className={cx("relative h-[30px] w-12 shrink-0 rounded-[15px] transition-colors duration-300", checked ? "bg-[hsl(var(--cp-owed))]" : "bg-[hsl(var(--cp-line))]")}>
        <span className={cx("absolute left-[3px] top-[3px] h-6 w-6 rounded-xl bg-card transition-transform duration-[400ms] ease-[cubic-bezier(.3,1.35,.5,1)]", checked && "translate-x-[18px]")} />
      </span>
    </button>
  );
}

/**
 * cookpool-desktop DK-3: the desktop width (1024px and wider), where a sheet or a panel is a
 * centred dialog (canvas.css) and the amount sheet and the + menu are popovers. Below it nothing
 * changes: the markup is the phone's, and these hooks do nothing.
 */
export const CV_DESK = 1024;
export function useDesk(): boolean { return useMinWidth(CV_DESK); }

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * A dialog holds the focus while it is open: it moves in on open (the first control, else the
 * dialog itself), Tab and Shift+Tab go round inside it, and closing hands it back to the opener.
 */
export function useDialogFocus(active: boolean, ref: React.RefObject<HTMLElement | null>): void {
  React.useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const items = () => Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
    (items()[0] ?? el).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const f = items();
      if (f.length === 0) { e.preventDefault(); el.focus(); return; }
      const first = f[0]!, last = f[f.length - 1]!, now = document.activeElement;
      if (!el.contains(now)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && now === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus({ preventScroll: true }); };
  }, [active, ref]);
}

/** Where a desktop popover sits: under what was clicked (above it when there is no room below), kept 16px inside the window. */
export type CvAnchor = { left: number; top: number; width: number; height: number };
export const anchorOf = (el: Element): CvAnchor => { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height }; };
export function popoverStyle(a: CvAnchor, width: number, view: { w: number; h: number }): React.CSSProperties {
  const left = Math.max(16, Math.min(a.left + a.width / 2 - width / 2, view.w - width - 16));
  const below = a.top + a.height + 8;
  return below < view.h * 0.55
    ? { left, top: below, width, maxHeight: view.h - below - 16 }
    : { left, bottom: view.h - a.top + 8, width, maxHeight: a.top - 24 };
}

/** The dialog's round × (desktop only: the phone closes with the handle, the veil or Back). */
function CanvasCloseX({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <button type="button" aria-label="Close" onClick={onClose} data-cv="close" className={cx("cv-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background", className)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  );
}

/** The bottom sheet: veil, drag handle, title, and a close on the veil, Escape, Back or a drag down (NV-7). From 1024px a centred dialog (480) with its ×. */
export function CanvasSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children?: React.ReactNode }) {
  useLayerBack(open, onClose);
  const desk = useDesk();
  const ref = React.useRef<HTMLDivElement>(null);
  useDialogFocus(open && desk, ref);
  const veil = React.useRef<HTMLDivElement>(null);
  useDragToClose(ref, veil, !desk, onClose);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <CanvasPortal>
    <>
      <div ref={veil} aria-hidden="true" data-open={open} className="cv-sheet-veil" onClick={onClose} />
      <div ref={ref} tabIndex={desk ? -1 : undefined} role="dialog" aria-modal="true" aria-label={title} aria-hidden={!open} data-cv="sheet" data-open={open} className="cv-sheet text-foreground">
        <span aria-hidden="true" className="cv-handle mx-auto mb-3 block h-1.5 w-10 rounded-full bg-[hsl(var(--cp-line))]" />
        {desk ? (
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-[18px] font-semibold">{title}</h2><CanvasCloseX onClose={onClose} /></div>
        ) : (
          <h2 className="mb-3 text-[18px] font-semibold">{title}</h2>
        )}
        {children}
      </div>
    </>
    </CanvasPortal>
  );
}

/**
 * The kitchen's tall sheet (CV-6, the Main board's "KITCHEN SHEET": To buy,
 * What can I cook?): the cream ground, radius 30, the handle, its title (20,
 * 800) with a round close, and a body that scrolls; `height` is the board's
 * share of the screen ("62%", "86%"). From 1024px a centred dialog (560), as tall as it needs up to its cap.
 */
export function CanvasPanel({ open, onClose, title, height = "62%", children }: { open: boolean; onClose: () => void; title: string; height?: string; children?: React.ReactNode }) {
  useLayerBack(open, onClose);
  const desk = useDesk();
  const ref = React.useRef<HTMLDivElement>(null);
  useDialogFocus(open && desk, ref);
  const veil = React.useRef<HTMLDivElement>(null);
  useDragToClose(ref, veil, !desk, onClose);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <CanvasPortal>
    <>
      <div ref={veil} aria-hidden="true" data-open={open} className="cv-sheet-veil" onClick={onClose} />
      <div ref={ref} tabIndex={desk ? -1 : undefined} role="dialog" aria-modal="true" aria-label={title} aria-hidden={!open} data-cv="panel" data-open={open} className="cv-panel text-foreground" style={{ height: height.replace("%", "dvh") }}>
        <div className="px-5 pt-2.5">
          <span aria-hidden="true" className="cv-handle mx-auto mb-3 block h-[5px] w-10 rounded-[3px] bg-[hsl(var(--cp-line))]" />
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold">{title}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="cv-press flex h-10 w-10 items-center justify-center rounded-full bg-card">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3.5">{children}</div>
      </div>
    </>
    </CanvasPortal>
  );
}

/** Where a morph grows from: the tapped element's rect, or a point. */
export type MorphFrom = { x: number; y: number; w?: number; h?: number; r?: number };
export const morphFromElement = (el: Element): MorphFrom => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: 24 }; };
/** The clip-path a closed morph sits at: the source rect (or a dot at the point). */
export function morphClip(from: MorphFrom | null): string {
  if (!from) return "inset(0 0 0 0 round 0px)";
  const w = from.w ?? 0, h = from.h ?? 0;
  return `inset(${from.y}px calc(100% - ${from.x + w}px) calc(100% - ${from.y + h}px) ${from.x}px round ${from.r ?? (w ? 24 : 28)}px)`;
}

/** Where a morph grows from, as a transform origin: the tapped row's middle, or the screen's. */
export function morphOrigin(from: MorphFrom | null): string {
  if (!from) return "50% 50%";
  return `${Math.round(from.x + (from.w ?? 0) / 2)}px ${Math.round(from.y + (from.h ?? 0) / 2)}px`;
}

/** The pane a CanvasSplit offers its morphs at desktop width; null below 1024px or outside a split. */
const SplitPane = React.createContext<HTMLElement | null>(null);

/**
 * Two panes (cookpool-desktop DK-4, design §3): from 1024px the list keeps 380–440px and the pane
 * takes the rest, each scrolling on its own beside the rail. A `CanvasMorph` inside the list opens in
 * the pane instead of over the whole screen, and `open` (what is open, `kind:id`) is written to the
 * address as `?open=` with a replace, so a refresh lands on it. Below 1024px it renders the list
 * alone, exactly as before, and the morphs stay full-screen.
 */
export function CanvasSplit({ open, label, empty, children }: { open: string | null; label: string; empty?: React.ReactNode; children?: React.ReactNode }) {
  const desk = useDesk();
  const [pane, setPane] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!desk || typeof window === "undefined") return;
    const next = withSplitOpen(window.location.pathname + window.location.search + window.location.hash, open);
    if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, "", next);
  }, [desk, open]);
  if (!desk) return <>{children}</>;
  return (
    <div data-cv="split" className="sticky top-0 grid h-dvh min-w-0 flex-1 grid-cols-[minmax(380px,440px)_minmax(0,1fr)]">
      <div data-cv="split-list" className="min-h-0 overflow-y-auto">
        <SplitPane.Provider value={pane}>{children}</SplitPane.Provider>
      </div>
      <section ref={setPane} aria-label={label} data-cv="split-pane" data-open={open !== null} className="relative min-h-0 overflow-hidden border-l border-[hsl(var(--cp-line))] bg-[hsl(var(--cp-card))]">
        {open === null && empty ? <div className="flex h-full items-center justify-center p-8 text-center text-[14px] font-semibold text-muted-foreground">{empty}</div> : null}
      </section>
    </div>
  );
}

/** A morph opened in a split's pane: it fills the pane and scrolls on its own; Back and Escape close it. */
function PaneMorph({ pane, open, label, onClose, children }: { pane: HTMLElement; open: boolean; label: string; onClose: (() => void) | undefined; children?: React.ReactNode }) {
  React.useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // A dialog over the page takes the Escape first.
      if (document.querySelector('[aria-modal="true"][data-open="true"]')) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return <>{createPortal(
    <div role="region" aria-label={label} data-cv="pane-morph" className="cv-rise absolute inset-0 overflow-y-auto bg-[hsl(var(--cp-card))]">
      <div className="flex min-h-full flex-col">{children}</div>
    </div>,
    pane,
  )}</>;
}

/** The morph: a full screen that grows out of what was tapped (a row, the +). Inside a CanvasSplit at desktop width it opens in the pane. */
export function CanvasMorph({ open, from, label, onClose, children }: { open: boolean; from: MorphFrom | null; label: string; onClose?: () => void; children?: React.ReactNode }) {
  useLayerBack(open, onClose);
  const pane = React.useContext(SplitPane);
  if (pane) return <PaneMorph pane={pane} open={open} label={label} onClose={onClose}>{children}</PaneMorph>;
  return (
    <CanvasPortal>
    <div role="dialog" aria-modal="true" aria-label={label} aria-hidden={!open} data-cv="morph" data-open={open} className="cv-morph overflow-y-auto" style={{ transformOrigin: morphOrigin(from) }}>
      {/* A column at least the layer's height: a footer pins with `sticky bottom-0 mt-auto` (never `fixed`, which the grow transform would carry). */}
      <div className="cv-in flex min-h-full flex-col">{children}</div>
    </div>
    </CanvasPortal>
  );
}

/** The dark tray above the tab bar: "n picked" and its actions. */
export function CanvasTray({ count, noun = "picked", children }: { count: number; noun?: string; children?: React.ReactNode }) {
  return (
    <CanvasPortal>
    <div data-cv="tray" data-open={count > 0} aria-hidden={count === 0} className="cv-tray fixed inset-x-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[448px] items-center gap-3 rounded-[22px] bg-[hsl(var(--cp-tray))] px-4 py-3 text-[hsl(var(--cp-on-tray))]">
      <span className="flex-1"><span key={count} className="cv-bump cv-num inline-block font-bold">{count}</span> <span>{noun}</span></span>
      {children}
    </div>
    </CanvasPortal>
  );
}

/** The one toast line, at the top. */
export function CanvasToast({ message }: { message: string | null }) {
  return (
    <CanvasPortal>
    <div role="status" aria-live="polite" data-cv="toast" data-open={message !== null} className="cv-toast fixed inset-x-4 top-[calc(12px+env(safe-area-inset-top))] z-[80] mx-auto max-w-[448px] truncate rounded-[18px] bg-[hsl(var(--cp-tray))] px-4 py-3 text-center text-[14px] font-semibold text-[hsl(var(--cp-on-tray))]">
      {message ?? ""}
    </div>
    </CanvasPortal>
  );
}

export interface CanvasTabItem { href: string; label: string; icon: React.ReactNode }

/** The floating tab bar (the Main board: 66px, radius 24, the + a rounded square beside it): four tabs whose active one stretches into a labelled pill. */
export function CanvasTabBar({ tabs, active, plusOpen, onPlus }: { tabs: readonly CanvasTabItem[]; active: string; plusOpen: boolean; onPlus: () => void }) {
  return (
    <nav aria-label="Main" data-cv="tab-bar" className="fixed inset-x-4 bottom-[calc(18px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-[448px] items-center gap-2">
      <div className="flex h-[66px] flex-1 items-center gap-0.5 rounded-[24px] bg-[hsl(var(--cp-nav-bg))] px-2 shadow-[var(--cp-shadow-nav)]">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.href === active ? "page" : undefined} aria-label={t.label} className="cv-tab">
            {t.icon}<span className="cv-lbl">{t.label}</span>
          </Link>
        ))}
      </div>
      <button type="button" aria-label={plusOpen ? "Close" : "Add"} aria-expanded={plusOpen} onClick={onPlus} data-cv="plus" className="cv-plus cv-press flex h-[66px] w-[66px] shrink-0 items-center justify-center rounded-[24px] bg-primary text-primary-foreground shadow-[var(--cp-shadow-nav)]">
        <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
      </button>
    </nav>
  );
}

export interface CanvasPlusItem { label: string; icon: FoodIconName; href?: string; onPick?: () => void }

/**
 * The + menu: food-icon choices that rise above the +. From 1024px, given `anchor` (the + that
 * opened it, e.g. the rail's button), a popover beside it that holds the focus; without one, as on the phone.
 */
export function CanvasPlusMenu({ open, items, onClose, anchor = null }: { open: boolean; items: readonly CanvasPlusItem[]; onClose: () => void; anchor?: CvAnchor | null }) {
  const desk = useDesk();
  const pop = desk && anchor !== null;
  const ref = React.useRef<HTMLDivElement>(null);
  useDialogFocus(open && desk, ref);
  React.useEffect(() => {
    if (!open || !desk) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, desk, onClose]);
  const style = pop && typeof window !== "undefined" ? popoverStyle(anchor, Math.max(anchor.width, 340), { w: window.innerWidth, h: window.innerHeight }) : undefined;
  return (
    <CanvasPortal>
    <>
      <div aria-hidden="true" data-open={open} className="cv-sheet-veil" onClick={onClose} />
      <div ref={ref} tabIndex={desk ? -1 : undefined} role="menu" aria-label="Add" aria-hidden={!open} data-cv="plus-menu" data-open={open} className={pop ? "cv-sheet cv-pop" : "cv-sheet !bottom-[calc(88px+env(safe-area-inset-bottom))] !mx-4 !rounded-[28px] !pb-4"} style={style}>
        <div className="grid grid-cols-2 gap-2">
          {items.map((it) => {
            const body = <><CanvasFoodTile name={it.icon} /><span className="font-semibold">{it.label}</span></>;
            const cls = "cv-press flex min-h-16 items-center gap-3 rounded-[22px] bg-background px-3";
            return it.href
              ? <Link key={it.label} role="menuitem" href={it.href} onClick={onClose} className={cls}>{body}</Link>
              : <button key={it.label} type="button" role="menuitem" onClick={() => { it.onPick?.(); onClose(); }} className={cls}>{body}</button>;
          })}
        </div>
      </div>
    </>
    </CanvasPortal>
  );
}

/**
 * CV-17: the Recipe and Guided boards' pushed page, for screens no board
 * draws (New recipe, Edit, the plan, Cooked!). `CanvasPage` is the full-bleed
 * cream page under the frame's gutter; `CanvasHead` its white head, rounded
 * below (32): the round Back and the trailing actions, then an optional tile
 * (72, radius 24), the eyebrow (13/800 muted, caps), the title (24/800) and
 * the meta line (13/600 muted).
 */
export function CanvasPage({ children, label }: { children: React.ReactNode; label?: string }) {
  return <div data-cv="page" aria-label={label} className="cv-rise -mx-4 -mt-3 flex min-h-dvh flex-col bg-background sm:-mx-6">{children}</div>;
}
export function CanvasHead({ back, trailing, tile, eyebrow, title, meta, children }: {
  back: React.ReactNode; trailing?: React.ReactNode; tile?: React.ReactNode; eyebrow?: React.ReactNode; title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <div data-cv="head" className="rounded-b-[32px] bg-card px-5 pb-5 pt-4">
      <div className="flex items-center justify-between gap-2">{back}{trailing ? <div className="flex items-center gap-2">{trailing}</div> : null}</div>
      <div className="mt-3 flex items-center gap-3.5">
        {tile ? <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[24px] bg-[hsl(var(--cp-soon-tint))]">{tile}</span> : null}
        <div className="min-w-0 flex-1">
          {eyebrow ? <p className="truncate text-[13px] font-extrabold uppercase text-muted-foreground">{eyebrow}</p> : null}
          <h1 className="break-words text-[24px] font-extrabold leading-tight">{title}</h1>
          {meta ? <p className="cv-num text-[13px] font-semibold text-muted-foreground">{meta}</p> : null}
        </div>
      </div>
      {children}
    </div>
  );
}
/** The page's body under the head: 20px gutters, 14px between its cards. */
export const CV_PAGE_BODY = "flex flex-1 flex-col gap-3.5 px-5 py-4 pb-32";
/** A white card's caps label inside it ("STEPS · 5", "INGREDIENTS"): 12/800 muted. */
export const CV_CARD_LABEL = "text-[12px] font-extrabold uppercase text-muted-foreground";
/** A field on a white card: the cream fill, radius 14, 48 tall, 15/700, no border. */
export const CV_FIELD = "h-12 w-full rounded-[14px] border-0 bg-background px-3.5 text-[15px] font-bold placeholder:font-semibold placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** A step's number on the tint (the Recipe board: 24, 12/800). */
export function CanvasStepNumber({ n, quiet = false }: { n: number; quiet?: boolean }) {
  return <span aria-hidden="true" className={cx("cv-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold", quiet ? "bg-[hsl(var(--cp-line))] text-muted-foreground" : "bg-[hsl(var(--cp-accent-tint))] text-[hsl(var(--cp-accent-text))]")}>{n}</span>;
}
/** The foot's big buttons (the Recipe and Guided boards: 56, radius 18, 16/800): filled, or white. */
export function cvBarButton(main: boolean): string {
  return cx("cv-press flex h-14 w-full items-center justify-center gap-2 rounded-[18px] px-4 text-[16px] font-extrabold disabled:opacity-50", main ? "bg-primary text-primary-foreground" : "bg-card text-foreground");
}
/** The foot held at the bottom over the cream: its buttons side by side (1 : 2 for two), or stacked with `stack`. */
export function CanvasFootBar({ children, stack = false }: { children: React.ReactNode; stack?: boolean }) {
  const n = React.Children.toArray(children).filter(Boolean).length;
  return (
    <div data-toast-above="" data-cv="foot-bar" className={cx("sticky bottom-[var(--cp-bottom-bar,0px)] z-30 mt-auto gap-2.5 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3", stack ? "flex flex-col" : cx("grid", n > 1 ? "grid-cols-[1fr_2fr]" : "grid-cols-1"))}>
      {children}
    </div>
  );
}
/** The round white Back as a button (the head's, on the card it sits on the cream). */
export function CanvasBackButton({ onBack, label = "Back" }: { onBack: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onBack} data-cv="back" className="cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-background">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  );
}
/** cookpool-canvas CV-17 (the pantry routes): the Main board's BOUGHT pushed screen — its header (Back, 22/800), white add field, Scan card, the bought line's stepper and ₹ box, a chip and the held button. */
export function CanvasPushedHeader({ title, onBack, backLabel, trailing }: { title: React.ReactNode; onBack: () => void; backLabel?: string; trailing?: React.ReactNode }) {
  return (
    <header data-cv="pushed-header" className="flex items-center gap-3">
      <CanvasBackButton onBack={onBack} {...(backLabel ? { label: backLabel } : {})} />
      <h1 className="min-w-0 flex-1 truncate text-[22px] font-extrabold">{title}</h1>
      {trailing}
    </header>
  );
}
/** The white field (the board's "Add an item"): wrap a label around an icon and its input. */
export const CV_ADD_FIELD = "flex h-[52px] items-center gap-2.5 rounded-[18px] bg-card px-4";
export const CV_ADD_FIELD_INPUT = "min-w-0 flex-1 border-0 bg-transparent text-[16px] font-semibold text-foreground outline-none placeholder:text-muted-foreground";
/** The pushed screen's body: one column, 14px between pieces, room under for the held button. */
export const CV_PUSHED = "cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-3.5 pb-36 text-foreground";
/** A choice chip (a category, Use by): white, or brown when on. */
export function cvChip(on: boolean): string {
  return cx("cv-press inline-flex min-h-10 items-center justify-center rounded-[14px] px-3.5 text-[14px] font-extrabold", on ? "bg-primary text-primary-foreground" : "bg-card text-foreground");
}
export function CanvasScanCard({ onClick, sub = "Items, amounts and prices fill in" }: { onClick: () => void; sub?: string }) {
  return (
    <button type="button" onClick={onClick} data-scan-card="" className="cv-press flex h-24 w-full items-center gap-3.5 rounded-[24px] bg-card px-4 text-left">
      <span aria-hidden="true" className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[20px] bg-[hsl(var(--cp-accent-tint))] text-primary">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2" /><path d="M8 9h8M8 12h8M8 15h5" /></svg>
      </span>
      <span className="flex-1"><span className="block text-[17px] font-extrabold">Scan the receipt</span><span className="block text-[13px] font-semibold text-muted-foreground">{sub}</span></span>
    </button>
  );
}
export function CanvasMiniStepper({ text, label, onLess, onMore, canLess = true, canMore = true, invalid = false, onText }: {
  text: React.ReactNode; label: string; onLess: () => void; onMore: () => void; canLess?: boolean; canMore?: boolean; invalid?: boolean; onText?: () => void;
}) {
  return (
    <span role="group" aria-label={label} data-cv="mini-stepper" className={cx("flex h-[38px] items-center rounded-[13px] bg-background", invalid && "shadow-[inset_0_0_0_2px_hsl(var(--cp-owe))]")}>
      <button type="button" aria-label={`Less ${label}`} disabled={!canLess} onClick={onLess} className="cv-press h-[38px] w-9 text-[18px] font-extrabold disabled:opacity-40">−</button>
      {onText
        ? <button type="button" onClick={onText} className="cv-num min-w-16 text-center text-[14px] font-extrabold">{text}</button>
        : <span role="status" className="cv-num min-w-16 text-center text-[14px] font-extrabold">{text}</span>}
      <button type="button" aria-label={`More ${label}`} disabled={!canMore} onClick={onMore} className="cv-press h-[38px] w-9 text-[18px] font-extrabold disabled:opacity-40">+</button>
    </span>
  );
}
/** The ₹ price box of a bought line (40 high, radius 13, on the cream, right-aligned 16/800). */
export function CanvasPriceBox({ prefix, value, label, onChange, placeholder, invalid = false }: {
  prefix: string; value: string; label: string; onChange: (text: string) => void; placeholder?: string; invalid?: boolean;
}) {
  return (
    <label data-cv="price-box" className={cx("flex h-10 w-[92px] shrink-0 items-center gap-0.5 rounded-[13px] bg-background px-2.5", invalid && "shadow-[inset_0_0_0_2px_hsl(var(--cp-owe))]")}>
      <span aria-hidden="true" className="text-[14px] font-extrabold text-muted-foreground">{prefix}</span>
      <input type="text" inputMode="decimal" autoComplete="off" aria-label={label} aria-invalid={invalid || undefined} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="cv-num w-full min-w-0 border-0 bg-transparent text-right text-[16px] font-extrabold text-foreground outline-none placeholder:text-muted-foreground" />
    </label>
  );
}
export const CV_HELD_BAR = "fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[480px] flex-col gap-2 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3";
export function cvHeldButton(ready: boolean): string {
  return cx("cv-press cv-num flex h-[58px] w-full items-center justify-center gap-2 rounded-[20px] px-4 text-[17px] font-extrabold transition-colors duration-300", ready ? "bg-primary text-primary-foreground" : "bg-muted-foreground/40 text-primary-foreground");
}

/** A rows card as a list (CV-17): the white card (radius 22), its `<li>` rows with a hairline between them. */
export function CanvasRowsList({ label, children }: { label?: string; children: React.ReactNode }) {
  return <ul aria-label={label} data-cv="rows-list" className="rounded-[22px] bg-card px-3.5 py-1 [&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">{children}</ul>;
}

/** A grey line in a white card (CV-17): an empty list, or what could not load, with its one quiet button. */
export function CanvasNote({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div data-cv="note" className="flex min-h-14 items-center justify-between gap-3 rounded-[22px] bg-card px-4 py-3">
      <p className="text-[13px] font-semibold text-muted-foreground">{children}</p>
      {action ?? null}
    </div>
  );
}

/** The desktop rail's place (cookpool-desktop DK-2): the tab bar's tinted pill with its word when active, icon and word always. */
export function CanvasRailItem({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <Link href={href} data-cv="rail-item" aria-current={active ? "page" : undefined} className={cx("cv-press flex h-[50px] items-center gap-3 rounded-[25px] px-4 text-[15px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", active ? "bg-[hsl(var(--cp-accent-tint))] text-primary" : "text-[hsl(var(--cp-nav-ink))] hover:bg-[hsl(var(--cp-accent-tint)/0.6)]")}>
      {icon}
      <span>{label}</span>
    </Link>
  );
}

/**
 * A single page capped at 720px and centred from 1024px (cookpool-desktop
 * DK-7, design.md §5): the recipe forms, the plan, Cooked!, the Cook tab and
 * a recipe link. Below 1024px it is `display: contents`, so the phone's
 * layout is untouched.
 */
export const CV_NARROW = "contents min-[1024px]:mx-auto min-[1024px]:block min-[1024px]:w-full min-[1024px]:max-w-[720px] min-[1024px]:[&>*]:mx-0";
export function CanvasNarrow({ children }: { children: React.ReactNode }) {
  return <div data-cv="narrow" className={CV_NARROW}>{children}</div>;
}
