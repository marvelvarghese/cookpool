"use client";

import * as React from "react";
import Link from "./link";
import type { Pantry } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { useProfile } from "./data";
import {
  CV_ADD_FIELD,
  CV_HEADING,
  CV_LINE,
  CV_ROW_SUB,
  CV_ROW_TITLE,
  CanvasLineBody,
  CanvasLineTile,
  CanvasScanCard,
  cvRowButton,
} from "../canvas/kit";
import { foodIconFor } from "./food-icons";
import { useBack } from "./back-ui";
import { KS_SURFACE, KsButton, KsPushedScreen } from "@/components/ks";
import { useMyRoles } from "./people-data";
import { usePantries } from "./pantry-data";
import { orderPantries, pantryKey } from "./pantry";
import { localIsoDay } from "./item-form";
import { useRestock, useShoppingRun } from "./restock-data";
import {
  pantryPick,
  pricePick,
  runGroups,
  runLines,
  runSummary,
  runToast,
  stepPick,
  toggleTick,
  type RunLine,
  type RunPicks,
  type TickedLine,
} from "./shopping-run";
import { RunLineEditor } from "./run-line-editor-ui";
import { readingText, receiptCard, receiptRun, receiptStartPicks, type ReceiptState } from "./receipt-run";
import { AiChip, ReceiptCapture, ReceiptProblem, ReceiptReading, SCAN_CHIP } from "./receipt-scan-ui";
import { ReceiptResult } from "./receipt-run-ui";
import { useReceiptScan } from "./receipt-scan-flow";
import { RECEIPT_ADJUST_DEFAULT, adjustCard, adjustedSummary, includedAdjustMinor, receiptAdjustments, type ReceiptAdjustChoice } from "./receipt-adjust";

/**
 * The shopping run (cookpool-pantry PN-6, design §6.3, the canvas's
 * BuyAgain), `/pantry/run`. On the canvas kit since cookpool-canvas CV-17,
 * in the Main board's BOUGHT look (the round Back and 22/800 title, Scan the
 * receipt as its card, rows cards on food tiles, the button held at the
 * foot). Before that: "Shopping run · 3" in the list run's look (RV-24:
 * the back chevron, 17 px section headings, + Add something else as a card,
 * no "Tick what you bought"), then Finished, Running low and You usually buy, each line
 * "Like last time: 2 L · ₹136 · Flat 4B" until ticked. Ticking (a 44 px
 * tick) opens the amount's − / +, the price (last time's for that amount,
 * editable) and the pantry (another you add to). Something new adds one
 * item (+ Add something else). The footer — "Paid by you · each goes to its own pantry" and
 * **Add 3 · ₹449** — writes them in one purchase, with one Undo. Nothing is
 * ticked to start with.
 *
 * Scan a receipt (cookpool-ai AI-8; new frame, AI available, the device's
 * switch on) sits at the top: the camera, then the photo being read, then
 * this run filled from the receipt — matched lines ticked, the ones to
 * check asked — with the same footer and the same one write.
 */
export function ShoppingRun() {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const restock = useRestock();
  const pantries = usePantries();
  const { roles } = useMyRoles();
  const recentSlugs = useRecentGroupSlugs();
  const shoppingRun = useShoppingRun();
  const close = useBack();
  const [now] = React.useState(() => new Date());
  const today = localIsoDay(now);
  const [picks, setPicks] = React.useState<RunPicks>({});
  const [choosing, setChoosing] = React.useState<string | null>(null);
  const idemKey = React.useRef(crypto.randomUUID());
  const scan = useReceiptScan();

  // Where a line can go: your own pantry, and groups where you are more than a viewer (Add item's rule).
  const writable = React.useMemo(
    () => orderPantries((pantries.data ?? []).filter((p) => p.kind === "personal" || roles.get(p.orgId) !== "viewer"), recentSlugs),
    [pantries.data, roles, recentSlugs],
  );
  const groups = React.useMemo(() => runGroups(restock.data, { now, today }), [restock.data, now, today]);
  // A receipt read (AI-8) fills the run with its own lines instead of the restock groups.
  const receipt = React.useMemo(
    () => (scan.read && writable.length > 0 ? receiptRun(scan.read.res, { restock: restock.data, pantries: writable, meId, categories: scan.read.categories }) : null),
    [scan.read, writable, restock.data, meId],
  );
  // The read's own picks: its matched lines ticked, set once when it arrives (derived state, set while rendering).
  const [started, setStarted] = React.useState<{ for: object | null; state: ReceiptState }>({ for: null, state: { picks: {}, answers: {} } });
  if (receipt && scan.read && started.for !== scan.read) setStarted({ for: scan.read, state: { picks: receiptStartPicks(receipt), answers: {} } });
  const receiptState = started.state;
  const setReceiptState = (update: (s: ReceiptState) => ReceiptState) => setStarted((x) => ({ ...x, state: update(x.state) }));
  const showsReceipt = receipt !== null && scan.read !== null && started.for === scan.read && scan.phase === "result";

  const lines = React.useMemo(() => (showsReceipt && receipt ? receipt.lines : runLines(groups)), [showsReceipt, receipt, groups]);
  const activePicks = showsReceipt ? receiptState.picks : picks;
  const summary = runSummary(lines, activePicks, { pantries: writable, today });
  const opened = new Map(summary.ticked.map((t) => [t.key, t] as const));

  // The receipt's taxes, charges and discounts (AI-14): asked once on a card, both on to start with, and
  // what is included spread over the ticked food lines by price — only in what is added, never in the boxes.
  const [adjustFor, setAdjustFor] = React.useState<{ for: object | null; choice: ReceiptAdjustChoice }>({ for: null, choice: RECEIPT_ADJUST_DEFAULT });
  const choice = scan.read && adjustFor.for === scan.read ? adjustFor.choice : RECEIPT_ADJUST_DEFAULT;
  const toggleAdjust = (key: keyof ReceiptAdjustChoice) => setAdjustFor({ for: scan.read, choice: { ...choice, [key]: !choice[key] } });
  const adjust = showsReceipt && scan.read ? receiptAdjustments(scan.read.res) : null;
  const nonFoodKeys = new Set(receipt?.nonFood.map((l) => l.key) ?? []);
  const foodTicked = receipt ? summary.ticked.filter((t) => t.currency === receipt.currency && t.priceMinor !== null && !nonFoodKeys.has(t.key)) : [];
  const nonFoodMinor = receipt?.nonFood.reduce((s, l) => s + (l.receipt?.priced ? l.line.last.priceMinor : 0), 0) ?? 0;
  const adjustView =
    adjust && receipt
      ? adjustCard(adjust, choice, {
          itemsMinor: foodTicked.reduce((s, t) => s + t.priceMinor!, 0),
          itemCount: foodTicked.length,
          paidMinor: receipt.totalMinor !== null ? receipt.totalMinor - nonFoodMinor : null,
          currency: receipt.currency,
        })
      : null;
  const footer =
    adjust && receipt ? adjustedSummary(summary, { adjustMinor: includedAdjustMinor(adjust, choice), currency: receipt.currency, nonFoodKeys }) : summary;

  const add = () => {
    if (!footer.request) return;
    const policyOf = (t: TickedLine) => {
      const p = writable.find((x) => pantryKey(x) === t.pantry);
      return p?.kind === "group" ? p.wastePolicy : null;
    };
    void shoppingRun({
      request: footer.request,
      where: footer.ticked.map((t) => ({ pantry: t.pantryRef, groupWastePolicy: policyOf(t) })),
      title: runToast(footer),
      meId,
      today,
      idempotencyKey: idemKey.current,
    });
    idemKey.current = crypto.randomUUID();
    setPicks({});
    setReceiptState(() => ({ picks: {}, answers: {} }));
    close();
  };

  if (scan.phase === "capture") {
    return <ReceiptCapture onPhoto={scan.take} onClose={scan.fromLink ? close : scan.reset} problem={scan.captureProblem} />;
  }
  if (scan.phase === "reading" || (scan.phase === "result" && !showsReceipt)) {
    return (
      <KsPushedScreen onBack={close} title="Shopping run">
        <div className="pb-4 min-[900px]:max-w-[640px]">
          <ReceiptReading photoUrl={scan.photoUrl} text={readingText(scan.found)} onCancel={scan.cancel} />
        </div>
      </KsPushedScreen>
    );
  }
  if (scan.phase === "problem" && scan.error) {
    return (
      <KsPushedScreen onBack={close} title="Shopping run">
        <div className="pb-4 min-[900px]:max-w-[640px]">
          <ReceiptProblem photoUrl={scan.photoUrl} error={scan.error} onRetake={scan.retake} onByHand={scan.reset} />
        </div>
      </KsPushedScreen>
    );
  }

  const loading = restock.loading || (!restock.data && !restock.error);
  return (
    <KsPushedScreen
      onBack={close}
      // One helper line on the screen (RV-19): the footer's. The count is what is ticked, as on the list run.
      action={showsReceipt ? <AiChip label={SCAN_CHIP} /> : undefined}
      title={showsReceipt ? "Shopping run" : <>Shopping run {summary.count > 0 ? <span className="text-slate-400 ks-dark:text-slate-500">· {summary.count}</span> : null}</>}
      footer={
        <div data-toast-above="" className="flex flex-col gap-2">
          <p className={cn("text-center text-slate-500 ks-dark:text-slate-400", CV_ROW_SUB)}>{footer.problem ?? "Paid by you · each goes to its own pantry"}</p>
          <KsButton variant="emerald" onClick={add} disabled={!footer.ready} className="w-full py-3.5 text-sm">
            {footer.label}
          </KsButton>
        </div>
      }
    >
    <div data-cv="shopping-run" className="mx-auto flex w-full max-w-[480px] flex-col gap-3.5">

      {showsReceipt && receipt && scan.read ? (
        <ReceiptResult
          run={receipt}
          card={receiptCard(receipt, summary.ticked, scan.read.at)}
          photoUrl={scan.photoUrl}
          state={receiptState}
          onState={setReceiptState}
          opened={opened}
          pantries={writable}
          adjust={adjustView}
          onAdjust={toggleAdjust}
        />
      ) : (
        <>
          {/* The way in, first and biggest (the Main board's Scan the receipt). */}
          {scan.shows ? <CanvasScanCard onClick={scan.open} sub="Fills prices and adds anything else you got" /> : null}
          {loading ? (
            <div className="space-y-3" aria-hidden>
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-[136px] w-full rounded-[22px]" />
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-[136px] w-full rounded-[22px]" />
            </div>
          ) : restock.error ? (
            <div className={cn("flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4", KS_SURFACE)}>
              <p className={cn(CV_ROW_SUB, "text-muted-foreground")}>Couldn&apos;t load what to restock. {restock.error.message}</p>
              <button type="button" className={cvRowButton(false)} onClick={restock.reload}>
                Try again
              </button>
            </div>
          ) : groups.length === 0 ? (
            <div className={cn("rounded-2xl p-4", KS_SURFACE)}>
              <p className={cn(CV_ROW_TITLE, "text-muted-foreground")}>Nothing finished or running low</p>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.id} aria-labelledby={`run-${g.id}`} className="flex flex-col gap-2">
                <h2 id={`run-${g.id}`} className={cn(CV_HEADING, "mx-1 font-ks-display")}>
                  {g.title}
                </h2>
                <ul data-cv="rows-card" className={cn("rounded-2xl px-3.5 py-1", KS_SURFACE)}>
                  {g.lines.map((l) => (
                    <RunLineView
                      key={l.key}
                      line={l}
                      ticked={opened.get(l.key) ?? null}
                      choosing={choosing === l.key}
                      pantries={writable}
                      onTick={() => {
                        setPicks((p) => toggleTick(p, l));
                        if (choosing === l.key) setChoosing(null);
                      }}
                      onStep={(delta) => setPicks((p) => stepPick(p, l, delta))}
                      onPrice={(text) => setPicks((p) => pricePick(p, l.key, text))}
                      onChoose={() => setChoosing((c) => (c === l.key ? null : l.key))}
                      onPantry={(key) => {
                        setPicks((p) => pantryPick(p, l.key, key, writable));
                        setChoosing(null);
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}

      <Link href="/pantry/new" className={cn(CV_ADD_FIELD, "cv-press text-[16px] font-semibold text-primary")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0"><path d="M12 5v14M5 12h14" /></svg>
        Add something else
      </Link>

    </div>
    </KsPushedScreen>
  );
}

function RunLineView({
  line,
  ticked,
  choosing,
  pantries,
  onTick,
  onStep,
  onPrice,
  onChoose,
  onPantry,
}: {
  line: RunLine;
  ticked: TickedLine | null;
  choosing: boolean;
  pantries: readonly Pantry[];
  onTick: () => void;
  onStep: (delta: 1 | -1) => void;
  onPrice: (text: string) => void;
  onChoose: () => void;
  onPantry: (key: string) => void;
}) {
  const on = ticked !== null;
  return (
    <li className="[&+&]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
      <div className={CV_LINE}>
        {line.tickable ? (
          <button
            type="button"
            aria-pressed={on}
            aria-label={`${on ? "Untick" : "Tick"} ${line.name}`}
            onClick={onTick}
            className={cn("cv-press relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]", on && "bg-primary text-primary-foreground")}
          >
            {on ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6" /></svg>
            ) : (
              <CanvasLineTile icon={foodIconFor(line.name)} initial={line.name} />
            )}
          </button>
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-background text-muted-foreground" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
          </span>
        )}
        <CanvasLineBody
          title={<span className={cn(!line.tickable && "text-muted-foreground")}>{line.name}</span>}
          sub={on ? line.why : (line.locked ?? line.like)}
          amount={ticked && ticked.priceMinor !== null ? `${ticked.prefix}${ticked.priceText}` : undefined}
        />
      </div>
      {ticked ? (
        <RunLineEditor
          name={line.name}
          ticked={ticked}
          choosing={choosing}
          pantries={pantries}
          onStep={onStep}
          onPrice={onPrice}
          onChoose={onChoose}
          onPantry={onPantry}
        />
      ) : null}
    </li>
  );
}
