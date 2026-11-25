"use client";

import * as React from "react";
import Link from "./link";
import { CookingPot, SlidersVertical } from "lucide-react";
import type { KitchenItem, KitchenStockMove, KitchenUsual } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import type { MemberNames } from "./members";
import type { ItemRef } from "./pantry";
import { pantryRow } from "./pantry-list";
import { UseSheet, type UseSheetTarget } from "./use-sheet-ui";
import { Face } from "./faces-ui";
import { useLogUse, useWasteItem } from "./pantry-data";
import { useBuyAgain } from "./buy-again-data";
import { defaultConsumers } from "./quick-use";
import { cookHref } from "./dish-maker";
import { localIsoDay } from "./item-form";
import { barTone, boughtText, leftPercent, leftText } from "./pantry";
import { StockBar } from "./pantry-ui";
import { memberLabel } from "./members";
import { runOutEstimate } from "./item-use";
import { useAskToUse, useAsks, useCancelAsk, useMinuteNow } from "./ask-data";
import { askButtonText, askName, askStatus } from "./ask-before-use";
import { AskLockIcon, AskStatusLine, AskWaitBox } from "./ask-ui";
import { canBuyAgain, canCheck, checkHref, quickPicks } from "./item-page";
import { useSetState } from "./set-row-ui";
import { pickWrite, type AmountPick } from "./amount-picker";

/**
 * The new frame's item page parts, on the canvas kit's look since
 * cookpool-canvas CV-17 (cookpool-pantry PN-7, design §5, the
 * canvas's ItemPage; cookpool-revamp RV-15, RvItem): the level ring, the
 * use row, "Runs out Tue", Who had it, and the actions — Got more, Finish
 * it, Wasted, then Fix how much is left and Cook with it. The page (`/pantry/[itemRef]`) puts them
 * in the design's order; its history, note and measures are its own.
 */

export interface ItemPartsCtx {
  itemRef: ItemRef;
  item: KitchenItem;
  meId: string | null;
  names: MemberNames;
  /** The group's members in its order (null for your own item, or while they load). */
  roster: readonly string[] | null;
  /** Your usual of it (PN-2's, with the part of the day's), or null. */
  usual: KitchenUsual | null;
}


// ── The calm top (cookpool-kitchen-calm KC-4) ───────────────────────────

/**
 * Whose it is and where (KC-4, the canvas's `Item`): your face or the
 * payer's, then "Asha's · Flat 4B" (or "Yours"), opening the group.
 */
export function ItemOwnerChip({ item, meId, names }: Pick<ItemPartsCtx, "item" | "meId" | "names">) {
  const group = item.pantry.kind === "group" ? item.pantry : null;
  const mine = !group || item.paidBy === meId;
  const owner = mine ? "Yours" : `${memberLabel(item.paidBy, meId, names)}'s`;
  const label = group ? `${owner} · ${group.name}` : "Yours · your kitchen";
  const body = (
    <>
      <Face subjectId={item.paidBy} meId={meId} names={names} className="h-6 w-6 text-[11px] font-medium" />
      <span className="truncate">{label}</span>
    </>
  );
  const cls = "flex min-h-8 max-w-full items-center gap-2 self-start text-[13px] font-bold text-muted-foreground";
  return group ? (
    <Link href={`/groups/${group.slug}`} className={cn(cls, "cv-press")}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

/** How much is left (KC-4): "1.2 kg", "of 2 kg · lasts till Tue", one bar — in place of the ring, Runs out and its own card. */
export function ItemLevel({ item, moves }: { item: KitchenItem; moves: readonly KitchenStockMove[] | null }) {
  const now = React.useMemo(() => new Date(), []);
  const estimate = moves ? runOutEstimate(moves, item, now) : null;
  const rest = [`of ${boughtText(item)}`, estimate?.short ?? null].filter(Boolean).join(" · ");
  return (
    <section aria-label="How much is left" data-cv="card" className="flex flex-col gap-3 rounded-[24px] bg-card p-4">
      <p className="cv-num flex flex-wrap items-baseline gap-x-2">
        <span className="text-[28px] font-extrabold tracking-[-0.02em]">{item.qtyLeftMilli > 0 ? leftText(item) : "None left"}</span>
        {item.qtyLeftMilli > 0 ? <span className="text-[13px] font-bold text-muted-foreground">{rest}</span> : null}
      </p>
      <StockBar percent={leftPercent(item)} tone={barTone(item)} thick />
    </section>
  );
}

// ── How much to use ────────────────────────────────────────────────

/** The use row's buttons: 48 px, on the tint; your usual on the accent. */
const QUICK =
  "cv-press cv-num flex h-[46px] min-w-0 items-center justify-center rounded-[16px] px-1.5 text-[14px] font-extrabold disabled:opacity-50";

/**
 * How much to use (RV-15, the board): one row of one-tap amounts — half
 * your usual, your usual on the accent, twice it — and More, the Pantry's
 * sheet (PN-5's `UseSheet`) with the full amount picker, who had it, Finish
 * it and the rest. A tap logs it at once for the people of last time, with
 * the ten-second Undo; when you must ask first (PN-9) the same taps ask
 * instead, and while an ask waits its box shows here with Cancel.
 */
export function QuickUse({ itemRef, item, usual, roster, meId, names }: ItemPartsCtx) {
  const logUse = useLogUse();
  const [sheet, setSheet] = React.useState<UseSheetTarget | null>(null);
  // Ask before use (cookpool-pantry PN-9): who you must ask first, and your ask while it waits.
  const askToUse = useAskToUse();
  const cancelAsk = useCancelAsk();
  const asks = useAsks();
  const now = useMinuteNow();
  const who = itemRef.kind === "group" ? askName(item, { names }) : null;
  const status = askStatus(item.id, asks.data?.mine ?? null, { now, names });
  const row = pantryRow(item, { usual, showPantry: false, meId, names, askName: who });
  const set = useSetState(row, item, roster, meId);
  const { consumers } = set;
  const picks = quickPicks(item, set.start);
  if (picks.length === 0) return null;
  const personal = item.pantry.kind === "personal";
  const ready = personal || consumers.length > 0;
  const use = (pick: AmountPick) => {
    if (!ready) return;
    const write = pickWrite(item, pick);
    if (who && itemRef.kind === "group") {
      void askToUse({ ref: itemRef, item, ...write, consumers, idempotencyKey: crypto.randomUUID(), meId, names, who });
    } else {
      void logUse({ ref: itemRef, item, ...write, consumers, idempotencyKey: crypto.randomUUID(), meId, names });
    }
  };
  if (status?.phase === "waiting") return <AskWaitBox status={status} onCancel={() => void cancelAsk(status.ask)} />;
  return (
    <section aria-label={who ? `Ask ${who} for some` : "Use some"} className="flex flex-col gap-2">
      {status ? <AskStatusLine status={status} className="mt-0 px-1" /> : null}
      {who ? (
        <p className="mx-1 flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
          <AskLockIcon className="h-3.5 w-3.5" />
          {askButtonText(who)} first
        </p>
      ) : null}
      <div role="group" aria-label="Use some" className="grid grid-cols-4 gap-2">
        {picks.map((q) => (
          <button
            key={q.label}
            type="button"
            disabled={!ready}
            aria-label={who ? `${askButtonText(who)} for ${q.label}` : `Use ${q.label}`}
            onClick={() => use(q.pick)}
            className={cn(QUICK, q.usual ? "bg-primary text-primary-foreground" : "bg-card text-foreground")}
          >
            <span className="truncate">{q.label}</span>
          </button>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label="Other amount"
          onClick={() => setSheet({ row, item: { ...item, canUse: true }, usual })}
          className={cn(QUICK, "col-start-4 bg-background text-foreground shadow-[inset_0_0_0_2px_hsl(var(--cp-line))]")}
        >
          Other
        </button>
      </div>
      {/* The Pantry's More… sheet (PN-5): the full amount picker, who had it, Log, Finish it, Wasted, Cook with it. */}
      <UseSheet target={sheet} onClose={() => setSheet(null)} meId={meId} onLogged={() => undefined} />
    </section>
  );
}

// ── The actions ────────────────────────────────────────────────────

/** The second row: quieter, no card under them. */
const SECONDARY_ACTION = "cv-press flex min-h-11 min-w-0 items-center justify-center gap-2 whitespace-nowrap px-2.5 text-[13px] font-extrabold text-primary";

/**
 * The board's one row (RV-15): Got more (one tap, like last time, with
 * Change and Undo), Finish it (logs the rest for the people of last time),
 * Wasted (at once, with the ten-second Undo, which puts it back and takes
 * back any charge). Under it, quieter: Fix how much is left (the stock
 * check) and Cook with it. Each shows only where it can be done: using needs
 * something left, getting more and checking a pantry you may change.
 */
export function ItemActionsRow({ itemRef, item, usual, roster, meId, names, canWrite }: ItemPartsCtx & { canWrite: boolean }) {
  const buyAgain = useBuyAgain();
  const logUse = useLogUse();
  const wasteItem = useWasteItem();
  const askToUse = useAskToUse();
  const live = canWrite && item.state === "active" && item.qtyLeftMilli > 0;
  // You must ask first (PN-9): Finish it asks for the rest; Wasted and Cook with it are the buyer's (the server refuses them).
  const who = itemRef.kind === "group" ? askName(item, { names }) : null;
  const buy = canBuyAgain(item, canWrite);
  const check = canCheck(item, canWrite);
  if (!live && !buy && !check) return null;

  const finish = () =>
    who && itemRef.kind === "group"
      ? void askToUse({
          ref: itemRef,
          item,
          qtyMilli: item.qtyLeftMilli,
          consumers: defaultConsumers(usual, roster, meId),
          idempotencyKey: crypto.randomUUID(),
          what: leftText(item),
          measure: null,
          meId,
          names,
          who,
        })
      : void logUse({
          ref: itemRef,
          item,
          qtyMilli: item.qtyLeftMilli,
          consumers: item.pantry.kind === "personal" ? [] : defaultConsumers(usual, roster, meId),
          idempotencyKey: crypto.randomUUID(),
          what: leftText(item),
          measure: null,
          meId,
          names,
        });
  // At once (SM-5, the board): none left on screen and the Undo toast up before the server answers; it says who was charged.
  const waste = () => void wasteItem({ ref: itemRef, item, meId, idempotencyKey: crypto.randomUUID() });

  type Act = { key: string; label: string; run: () => void; tone: string };
  const buttons = ([
    buy ? { key: "buy", label: "Got more", run: () => void buyAgain({ ref: itemRef, item, meId, today: localIsoDay(new Date()), idempotencyKey: crypto.randomUUID() }), tone: "" } : null,
    live ? { key: "finish", label: who ? "Ask for the rest" : "Finished", run: finish, tone: "" } : null,
    live && !who ? { key: "waste", label: "Wasted", run: waste, tone: "text-cp-expired" } : null,
  ] as (Act | null)[]).filter((b): b is Act => b !== null);

  // KC-4 (the canvas's `Item`): one card, the three side by side; Cook with it is the header's pill,
  // Fix how much is left a quiet link under it.
  return (
    <section aria-label="Actions" className="space-y-1.5">
      {buttons.length > 0 ? (
        <div data-cv="rows-card" className="flex overflow-hidden rounded-[22px] bg-card [&>*+*]:shadow-[inset_1px_0_0_hsl(var(--cp-line))]">
          {buttons.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={b.run}
              className={cn("cv-press h-14 min-w-0 flex-1 truncate px-2 text-[15px] font-extrabold", b.tone || "text-foreground")}
            >
              {b.label}
            </button>
          ))}
        </div>
      ) : null}
      {check ? (
        <div className="flex justify-center">
          <Link href={checkHref(itemRef)} className={SECONDARY_ACTION}>
            <SlidersVertical className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span className="truncate">Fix how much is left</span>
          </Link>
        </div>
      ) : null}
    </section>
  );
}

/** Cook with it (KC-4): the header's small pill, where you may cook with it. */
export function CookWithItPill({ itemRef, item, canWrite, names }: Pick<ItemPartsCtx, "itemRef" | "item" | "names"> & { canWrite: boolean }) {
  const live = canWrite && item.state === "active" && item.qtyLeftMilli > 0;
  const who = itemRef.kind === "group" ? askName(item, { names }) : null;
  if (!live || who) return null;
  return (
    <Link href={cookHref(itemRef)} className="cv-press flex h-11 shrink-0 items-center gap-1.5 rounded-[22px] bg-card px-4 text-[13px] font-extrabold text-foreground">
      <CookingPot className="h-4 w-4" aria-hidden />
      Cook with it
    </Link>
  );
}
