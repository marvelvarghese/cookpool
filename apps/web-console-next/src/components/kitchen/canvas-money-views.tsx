"use client";

import * as React from "react";
import type { SettleMethod } from "@saas/spliteco-ui/settle-box";
import { CanvasFace } from "../canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import type { FoodIconName } from "./food-icons";
import { METHODS, type BalanceCardView, type MoneyRowView, type MoneyTone, type PairRow } from "./canvas-money";

/**
 * Money's pieces as the Main board draws them (cookpool-canvas CV-10): the
 * balance card, a People or Groups row, the page that grows out of a row,
 * and Settle up's two steps. Presentational only, so the tests render them;
 * `canvas-money-ui.tsx` reads and writes.
 */

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
export const TONE_INK: Record<MoneyTone, string> = { get: "text-[hsl(var(--cp-owed))]", owe: "text-[hsl(var(--cp-owe))]", plain: "text-muted-foreground" };

const BackIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
);

/** The round Back of a morph: 44, on the cream (`onCard`) or white. */
export function MoneyBack({ onClick, onCard = false }: { onClick: () => void; onCard?: boolean }) {
  return (
    <button type="button" aria-label="Back" onClick={onClick} className={cx("cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full", onCard ? "bg-background" : "bg-card")}>
      <BackIcon />
    </button>
  );
}

/** The head: Money (22/800 compact), and Join and + New on the Groups side. */
export function MoneyTitle({ groups, onJoin, onNew }: { groups: boolean; onJoin: () => void; onNew: () => void }) {
  return (
    <header className="flex min-h-11 items-center justify-between">
      <h1 className="text-[22px] font-extrabold tracking-[-0.02em]">Money</h1>
      {groups ? (
        <div className="cv-bump flex gap-2">
          <button type="button" onClick={onJoin} className="cv-press h-11 rounded-[12px] bg-card px-3.5 text-[14px] font-extrabold">Join</button>
          <button type="button" onClick={onNew} className="cv-press h-11 rounded-[12px] bg-primary px-3.5 text-[14px] font-extrabold text-primary-foreground">+ New</button>
        </div>
      ) : null}
    </header>
  );
}

/** The balance card: compact 132 tall, radius 22, the 34/800 figure, YOU GET and YOU OWE, and the coins floating off its corner. */
export function BalanceCard({ view }: { view: BalanceCardView }) {
  return (
    <section data-money="balance" className="relative h-[132px] overflow-hidden rounded-[22px] bg-card p-3.5">
      <div className="text-[11px] font-extrabold text-muted-foreground">{view.label}</div>
      <div className="cv-num text-[34px] font-extrabold leading-tight tracking-[-0.03em]">{view.net}</div>
      <div className="relative z-[1] mt-2 flex gap-2">
        <div className="cv-num rounded-[12px] bg-background px-2.5 py-1.5"><div className="text-[10px] font-bold text-muted-foreground">YOU GET</div><div className="text-[14px] font-extrabold text-[hsl(var(--cp-owed))]">{view.get}</div></div>
        <div className="cv-num rounded-[12px] bg-background px-2.5 py-1.5"><div className="text-[10px] font-bold text-muted-foreground">YOU OWE</div><div className="text-[14px] font-extrabold text-[hsl(var(--cp-owe))]">{view.owe}</div></div>
      </div>
      {view.also ? <div className="relative z-[1] mt-1 text-[11px] font-semibold text-muted-foreground">{view.also}</div> : null}
      <span className="cv-float absolute -bottom-[14px] -right-2"><FoodIcon name="coins" size={92} /></span>
    </section>
  );
}

/** The 40 tile of a compact row: a group's food icon on its tint, a person's initial. */
function RowTile({ row, size = 40 }: { row: Pick<MoneyRowView, "name" | "icon">; size?: number }) {
  if (row.icon) return <FoodIcon name={row.icon} tile={size} size={Math.round(size * 0.62)} />;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size / 3) }} className="flex shrink-0 items-center justify-center bg-[hsl(var(--cp-accent-tint))] text-[16px] font-extrabold text-[hsl(var(--cp-accent-text))]">
      {row.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** A row of People or Groups: compact 54 tall, radius 16, the 40 tile, 15/800 name, 12/600 caption, the amount and its word in its colour. */
export function MoneyRow({ row, onOpen }: { row: MoneyRowView; onOpen: (el: HTMLElement) => void }) {
  const ink = TONE_INK[row.tone];
  return (
    <button type="button" data-money-row={row.id} onClick={(e) => onOpen(e.currentTarget)} className="cv-press flex h-[54px] w-full items-center gap-3 rounded-[16px] px-2 text-left">
      <RowTile row={row} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-extrabold leading-tight">{row.name}</span><span className="mt-0.5 block truncate text-[12px] font-semibold text-muted-foreground">{row.sub}</span></span>
      <span className="cv-num text-right"><span className={cx("block text-[15px] font-extrabold leading-tight", ink)}>{row.amount}</span><span className={cx("mt-0.5 block text-[11px] font-bold", ink)}>{row.word}</span></span>
    </button>
  );
}

/** The white head of a person's (or a group's) page: Back, the 72 tile, the name, the 40/800 amount and its word. */
export function DetailHead({ name, icon, amount, word, tone, onBack, onSettings }: { name: string; icon: FoodIconName | null; amount: string; word: string; tone: MoneyTone; onBack: () => void; onSettings?: () => void }) {
  const ink = TONE_INK[tone];
  return (
    <div className="flex h-[250px] flex-col bg-card p-5 min-[1024px]:h-[236px] min-[1024px]:px-8 min-[1024px]:pt-6">
      <div className="flex items-center justify-between">
        <MoneyBack onCard onClick={onBack} />
        {/* A group's settings (members, invite, rules with Simplify debts, Leave): one drawer, no page of its own. */}
        {onSettings ? (
          <button type="button" aria-label="Group settings" aria-haspopup="dialog" onClick={onSettings} className="cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-background">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
          </button>
        ) : null}
      </div>
      <div className="mt-1 flex flex-col items-center">
        {icon ? <FoodIcon name={icon} tile={72} size={46} /> : (
          <span aria-hidden="true" className="flex h-[72px] w-[72px] items-center justify-center rounded-[24px] bg-[hsl(var(--cp-accent-tint))] text-[28px] font-extrabold text-[hsl(var(--cp-accent-text))]">{name.charAt(0).toUpperCase()}</span>
        )}
        <div className="mt-2.5 text-[18px] font-extrabold">{name}</div>
        <div className={cx("cv-num text-[40px] font-extrabold leading-[1.1] tracking-[-0.03em]", tone === "plain" ? "text-foreground" : ink)}>{amount}</div>
        <div className={cx("text-[13px] font-extrabold", ink)}>{word}</div>
      </div>
    </div>
  );
}

/** A line under the head: the 44 tile, 15/700 name, 12/600 when, the amount. */
export function DetailLine({ name, when, amount, icon, face, ink }: { name: string; when: string; amount: string; icon?: FoodIconName; face?: string; ink?: MoneyTone }) {
  return (
    <div className="flex items-center gap-3 py-2">
      {icon ? <FoodIcon name={icon} tile={44} size={28} /> : <CanvasFace name={face ?? name} size={44} />}
      <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-bold">{name}</div><div className="text-[12px] font-semibold text-muted-foreground">{when}</div></div>
      <div className={cx("cv-num text-[15px] font-extrabold", ink && ink !== "plain" ? TONE_INK[ink] : undefined)}>{amount}</div>
    </div>
  );
}

/** The page's buttons: the quiet one (Remind, Later), when there is one, and Settle up. */
export function DetailButtons({ second, onSecond, onSettle, secondDisabled = false }: { second?: string; onSecond?: () => void; onSettle: () => void; secondDisabled?: boolean }) {
  return (
    <div className="sticky bottom-0 z-[1] mt-auto bg-[hsl(var(--cp-card))] px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 min-[1024px]:px-8 min-[1024px]:pb-6">
      <div className={cx("mx-auto grid max-w-[440px] gap-2.5", second ? "grid-cols-2" : "grid-cols-1")}>
      {second ? <button type="button" onClick={onSecond} disabled={secondDisabled} className="cv-press h-14 rounded-[18px] bg-background text-[16px] font-extrabold disabled:opacity-50">{second}</button> : null}
      <button type="button" onClick={onSettle} className="cv-press h-14 rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground">Settle up</button>
      </div>
    </div>
  );
}

/** Settle up's head: Back, the title (20/800) and the group line (13/700). */
export function SettleHead({ title, sub, onBack }: { title: string; sub: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <MoneyBack onClick={onBack} />
      <div className="min-w-0 flex-1"><div className="text-[20px] font-extrabold">{title}</div><div className="truncate text-[13px] font-bold text-muted-foreground">{sub}</div></div>
    </div>
  );
}

function Pair({ row, size }: { row: PairRow; size: number }) {
  return (
    <span className="flex items-center">
      <CanvasFace name={row.from} size={size} me={row.from === "You"} />
      <svg width={size === 36 ? 20 : 18} height={size === 36 ? 20 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="mx-0.5 text-muted-foreground"><path d="M5 12h14M14 7l5 5-5 5" /></svg>
      <CanvasFace name={row.to} size={size} me={row.to === "You"} />
    </span>
  );
}

/** Settle up's first step: YOURS, OTHERS IN THE GROUP, and Record a different payment. */
export function SettlePick({ mine, others, onPick, onCustom }: { mine: readonly PairRow[]; others: readonly PairRow[]; onPick: (row: PairRow) => void; onCustom: () => void }) {
  return (
    <div data-settle="pick" className="flex flex-col gap-3.5">
      <div className="cv-in">
        <div className="mx-1 mb-2 text-[12px] font-extrabold text-muted-foreground">YOURS</div>
        <div className="rounded-[22px] bg-card px-3 py-1">
          {mine.map((r, k) => (
            <button key={r.key} type="button" onClick={() => onPick(r)} className={cx("cv-press flex h-[68px] w-full items-center gap-2.5 text-left", k > 0 && "border-t border-[hsl(var(--cp-line))]")}>
              <Pair row={r} size={36} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-extrabold">{r.text}</span><span className={cx("cv-num block text-[12px] font-bold", TONE_INK[r.tone])}>{r.sub}</span></span>
              <span className={cx("cv-num text-[16px] font-extrabold", TONE_INK[r.tone])}>{r.amount}</span>
            </button>
          ))}
          {mine.length === 0 ? <div className="p-[18px] text-center text-[14px] font-bold text-[hsl(var(--cp-owed))]">✓ You&apos;re all settled here</div> : null}
        </div>
      </div>
      {others.length > 0 ? (
        <div className="cv-in">
          <div className="mx-1 mb-2 text-[12px] font-extrabold text-muted-foreground">OTHERS IN THE GROUP</div>
          <div className="rounded-[22px] bg-card px-3 py-1">
            {others.map((r, k) => (
              <button key={r.key} type="button" onClick={() => onPick(r)} className={cx("cv-press flex h-16 w-full items-center gap-2.5 text-left", k > 0 && "border-t border-[hsl(var(--cp-line))]")}>
                <Pair row={r} size={32} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{r.text}</span>
                <span className="cv-num text-[15px] font-extrabold">{r.amount}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <button type="button" onClick={onCustom} className="cv-press h-[54px] rounded-[18px] bg-card text-[15px] font-extrabold text-primary">Record a different payment</button>
    </div>
  );
}

export interface PayFormProps {
  from: string;
  to: string;
  amount: string;
  currencySymbol: string;
  hint: { text: string; tone: MoneyTone };
  /** "All ₹600" when part of what is owed is typed. */
  allLabel: string | null;
  method: SettleMethod;
  note: string;
  /** UPI from you opens your UPI app with their ID. */
  upiNote: boolean;
  onPickFrom: () => void;
  onPickTo: () => void;
  onSwap: () => void;
  onAmount: (text: string) => void;
  onAll: () => void;
  onMethod: (m: SettleMethod) => void;
  onNote: (text: string) => void;
}

function Who({ name, label, onClick }: { name: string; label: "FROM" | "TO"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="cv-press flex flex-1 flex-col items-center gap-1.5">
      <span className="text-[22px]"><CanvasFace name={name} size={60} me={name === "You"} /></span>
      <span className="text-[12px] font-extrabold text-muted-foreground">{label}</span>
      <span className="text-[15px] font-extrabold">{name} ▾</span>
    </button>
  );
}

/** Record a payment: FROM ⇄ TO, the 54/800 amount, the hint with All, UPI | Cash | Bank, and the note. */
export function PayForm(p: PayFormProps) {
  return (
    <div data-settle="pay" className="flex flex-col gap-3.5">
      <div className="cv-in flex items-center justify-between rounded-[24px] bg-card p-4">
        <Who name={p.from} label="FROM" onClick={p.onPickFrom} />
        <button type="button" onClick={p.onSwap} aria-label="Swap who paid" className="cv-press flex h-11 w-11 items-center justify-center rounded-full bg-background">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg>
        </button>
        <Who name={p.to} label="TO" onClick={p.onPickTo} />
      </div>
      <label className="cv-in flex items-baseline justify-center gap-1 pt-1.5">
        <span className="text-[38px] font-extrabold text-muted-foreground">{p.currencySymbol}</span>
        <input value={p.amount} onChange={(e) => p.onAmount(e.target.value)} inputMode="decimal" placeholder="0" aria-label="Amount" className="cv-num w-[200px] border-0 bg-transparent text-[54px] font-extrabold tracking-[-0.03em] text-foreground outline-none" />
      </label>
      <div className={cx("cv-in cv-num flex items-center justify-center gap-2.5 text-[13px] font-bold", p.hint.tone === "get" ? TONE_INK.get : "text-muted-foreground")}>
        <span>{p.hint.text}</span>
        {p.allLabel ? <button type="button" onClick={p.onAll} className="cv-press h-[30px] rounded-[10px] bg-[hsl(var(--cp-accent-tint))] px-3 text-[12px] font-extrabold text-primary">{p.allLabel}</button> : null}
      </div>
      <div role="radiogroup" aria-label="How" className="cv-in flex gap-[3px] rounded-[14px] bg-[hsl(var(--cp-line))] p-1">
        {METHODS.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={p.method === m.value} onClick={() => p.onMethod(m.value)} className={cx("h-10 flex-1 rounded-[11px] text-[14px] font-extrabold", p.method === m.value ? "bg-card text-foreground shadow-[var(--cp-shadow-card)]" : "text-muted-foreground")}>{m.label}</button>
        ))}
      </div>
      <label className="cv-in flex h-[50px] items-center rounded-[16px] bg-card px-3.5">
        <input value={p.note} onChange={(e) => p.onNote(e.target.value)} placeholder="Note · optional" aria-label="Note" maxLength={140} className="flex-1 border-0 bg-transparent text-[16px] text-foreground outline-none" />
      </label>
      {p.upiNote ? <div className="text-center text-[12px] font-semibold text-muted-foreground">Opens your UPI app with {p.to}&apos;s ID. Come back and tap “I paid”.</div> : null}
    </div>
  );
}

/** The held button at the bottom of Record a payment: 58 tall, radius 20, grey until it can save. */
export function PaySave({ label, ready, busy, onSave }: { label: string; ready: boolean; busy: boolean; onSave: () => void }) {
  return (
    <div className="sticky bottom-0 z-[1] mt-auto w-full bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 min-[1024px]:px-8 min-[1024px]:pb-6">
      <button type="button" onClick={onSave} disabled={!ready || busy} aria-busy={busy} className={cx("cv-press cv-num h-[58px] w-full rounded-[20px] min-[1024px]:mx-auto min-[1024px]:block min-[1024px]:max-w-[440px] text-[17px] font-extrabold text-primary-foreground", ready ? "bg-primary" : "bg-[hsl(var(--input))]")}>{label}</button>
    </div>
  );
}

/** A shared split on a person's page: its icon, title, group and day, and where it leaves you. Opens it in full. */
export function SplitLine({ title, sub, amount, word, tone, icon, onOpen }: { title: string; sub: string; amount: string; word: string; tone: MoneyTone; icon: FoodIconName; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} data-split-line="" className="cv-press flex w-full items-center gap-3 py-2 text-left">
      <FoodIcon name={icon} tile={44} size={28} />
      <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-bold">{title}</div><div className="truncate text-[12px] font-semibold text-muted-foreground">{sub}</div></div>
      <div className="text-right"><div className={cx("cv-num text-[15px] font-extrabold", tone !== "plain" ? TONE_INK[tone] : undefined)}>{amount}</div><div className={cx("text-[11px] font-bold", tone !== "plain" ? TONE_INK[tone] : "text-muted-foreground")}>{word}</div></div>
    </button>
  );
}

/** A section's caps label inside a layer. */
export function DetailLabel({ children }: { children: React.ReactNode }) {
  return <div className="cv-num mt-3 text-[12px] font-extrabold uppercase tracking-[.04em] text-muted-foreground">{children}</div>;
}

/** One split in full, inside its sheet: the total, how it was split, who paid, and everyone's share. */
export function SplitDetailBody({ total, sub, how, paid, shares }: { total: string; sub: string; how: string | null; paid: { id: string; name: string; amount: string }[]; shares: { id: string; name: string; amount: string; me: boolean }[] }) {
  return (
    <div className="flex flex-col gap-1 pb-4">
      <div className="cv-num text-[34px] font-extrabold tracking-[-0.03em]">{total}</div>
      <div className="text-[13px] font-semibold text-muted-foreground">{sub}{how ? ` · ${how}` : ""}</div>
      <DetailLabel>Paid by</DetailLabel>
      {paid.map((p) => <DetailLine key={`p-${p.id}`} name={p.name} face={p.name} when="paid" amount={p.amount} />)}
      <DetailLabel>Each one&apos;s share</DetailLabel>
      {shares.map((s) => <DetailLine key={`s-${s.id}`} name={s.name} face={s.name} when={s.me ? "your share" : "their share"} amount={s.amount} />)}
    </div>
  );
}
