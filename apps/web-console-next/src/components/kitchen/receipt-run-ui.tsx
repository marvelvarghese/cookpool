"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import type { Pantry } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { CV_LABEL } from "../canvas/kit";

const ROWS = "rounded-[22px] bg-card px-3.5 py-1 [&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]";
import { RunLineEditor } from "./run-line-editor-ui";
import { pantryPick, pricePick, stepPick, toggleTick, type RunLine, type RunPicks, type TickedLine } from "./shopping-run";
import {
  answerChange,
  answerYes,
  checkQuestion,
  nonFoodText,
  receiptLineName,
  receiptPantryLabel,
  receiptPrice,
  receiptQuantity,
  renamePick,
  type ReceiptAnswers,
  type ReceiptCard,
  type ReceiptRun,
  type ReceiptState,
} from "./receipt-run";
import { AI_EDGE, AiChip, ReceiptCardView, SCAN_CHIP, TickButton } from "./receipt-scan-ui";
import { ReceiptAdjustCard } from "./receipt-adjust-ui";
import type { AdjustCard, ReceiptAdjustChoice } from "./receipt-adjust";

/**
 * The shopping run filled from a receipt (cookpool-ai AI-8, the canvas's
 * AiReceipt, result): the receipt's card, MATCHED (ticked), CHECK N (a
 * question each until answered) and the non-food lines left out behind Show.
 * Every row is a PN-6 run line: ticked, it opens the same − / +, price and
 * pantry; the run's footer and Add are `ShoppingRun`'s.
 */
export function ReceiptResult({
  run,
  card,
  photoUrl,
  state,
  onState,
  opened,
  pantries,
  adjust = null,
  onAdjust,
}: {
  run: ReceiptRun;
  card: ReceiptCard;
  photoUrl: string | null;
  state: ReceiptState;
  onState: (update: (s: ReceiptState) => ReceiptState) => void;
  opened: ReadonlyMap<string, TickedLine>;
  pantries: readonly Pantry[];
  /** The taxes, charges and discounts card (AI-14); null when the receipt has none. */
  adjust?: AdjustCard | null;
  onAdjust?: (key: keyof ReceiptAdjustChoice) => void;
}) {
  const [open, setOpen] = React.useState<string | null>(null);
  const [choosing, setChoosing] = React.useState<string | null>(null);
  const [showNonFood, setShowNonFood] = React.useState(false);
  const setPicks = (f: (p: RunPicks) => RunPicks) => onState((s) => ({ ...s, picks: f(s.picks) }));

  const row = (l: RunLine, answered?: ReceiptAnswers[string]) => (
    <ReceiptRow
      key={l.key}
      line={l}
      ticked={opened.get(l.key) ?? null}
      naming={answered === "change"}
      open={open === l.key}
      choosing={choosing === l.key}
      pantries={pantries}
      name={state.picks[l.key]?.name}
      onTick={() => {
        setPicks((p) => toggleTick(p, l));
        if (choosing === l.key) setChoosing(null);
      }}
      onOpen={() => {
        if (!state.picks[l.key]) setPicks((p) => toggleTick(p, l));
        setOpen((o) => (o === l.key ? null : l.key));
      }}
      onName={(text) => setPicks((p) => renamePick(p, l.key, text))}
      onStep={(delta) => setPicks((p) => stepPick(p, l, delta))}
      onPrice={(text) => setPicks((p) => pricePick(p, l.key, text))}
      onChoose={() => setChoosing((c) => (c === l.key ? null : l.key))}
      onPantry={(key) => {
        setPicks((p) => pantryPick(p, l.key, key, pantries));
        setChoosing(null);
      }}
    />
  );

  const nonFood = nonFoodText(run.nonFood);
  return (
    <>
      <ReceiptCardView card={card} photoUrl={photoUrl} />
      {adjust && onAdjust ? <ReceiptAdjustCard card={adjust} onToggle={onAdjust} /> : null}

      {run.matched.length > 0 ? (
        <section aria-labelledby="receipt-matched" className="flex flex-col gap-1.5">
          <h2 id="receipt-matched" className={cn(CV_LABEL, "uppercase text-cp-owed")}>
            Matched · {run.matched.length}
          </h2>
          <ul className={cn(ROWS, AI_EDGE)}>{run.matched.map((l) => row(l))}</ul>
        </section>
      ) : null}

      {run.check.length > 0 ? (
        <section aria-labelledby="receipt-check" className="flex flex-col gap-1.5">
          <h2 id="receipt-check" className={cn(CV_LABEL, "uppercase text-cp-soon")}>
            Check · {run.check.length}
          </h2>
          <ul className="flex flex-col gap-2">
            {run.check.map((l) => {
              const answered = state.answers[l.key];
              if (answered) {
                return (
                  <li key={l.key} className="list-none">
                    <ul className={cn(ROWS, AI_EDGE)}>{row(l, answered)}</ul>
                  </li>
                );
              }
              return (
                <CheckCard
                  key={l.key}
                  line={l}
                  onYes={() => onState((s) => answerYes(s, l))}
                  onChange={() => {
                    onState((s) => answerChange(s, l));
                    setOpen(l.key);
                  }}
                />
              );
            })}
          </ul>
        </section>
      ) : null}

      {nonFood ? (
        <section aria-label="Left out" className="flex flex-col gap-1.5">
          <p className="mx-1 flex flex-wrap items-center gap-x-1 text-[13px] font-semibold text-muted-foreground">
            <span>{nonFood}</span>
            <button
              type="button"
              aria-expanded={showNonFood}
              onClick={() => setShowNonFood((v) => !v)}
              className="cv-press inline-flex min-h-11 items-center gap-0.5 px-1.5 font-extrabold text-primary"
            >
              {showNonFood ? "Hide" : "Show"}
              <ChevronDown className={cn("h-4 w-4 transition-transform", showNonFood && "rotate-180")} aria-hidden />
            </button>
          </p>
          {showNonFood ? <ul className={ROWS}>{run.nonFood.map((l) => row(l))}</ul> : null}
        </section>
      ) : null}
    </>
  );
}

/** A CHECK question: the printed text, "Is this Paneer · 200 g · ₹95?", Yes, paneer and Change. */
function CheckCard({ line, onYes, onChange }: { line: RunLine; onYes: () => void; onChange: () => void }) {
  const q = checkQuestion(line);
  return (
    <li className="flex list-none flex-col gap-2 rounded-[20px] bg-cp-soon-tint p-3.5">
      <span className="truncate font-mono text-xs text-cp-soon">{line.receipt?.text}</span>
      <span className="text-[15px] font-extrabold text-foreground">{q.question}</span>
      <span className={cn("grid gap-2", q.yes ? "grid-cols-[2fr_1fr]" : "grid-cols-1")}>
        {q.yes ? (
          <button
            type="button"
            onClick={onYes}
            className="cv-press min-h-11 truncate rounded-[13px] bg-primary px-3 text-[13px] font-extrabold text-primary-foreground"
          >
            {q.yes}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onChange}
          className="cv-press min-h-11 rounded-[13px] bg-card px-3 text-[13px] font-extrabold text-foreground"
        >
          {q.change}
        </button>
      </span>
    </li>
  );
}

/**
 * One receipt line as a run line: the tick, the printed text in small
 * monospace above "Milk · 2 L", the pantry chip and the price. Tapping the
 * line opens PN-6's editor (ticking it); after Change, a name box too.
 */
function ReceiptRow({
  line,
  ticked,
  naming,
  open,
  choosing,
  pantries,
  name,
  onTick,
  onOpen,
  onName,
  onStep,
  onPrice,
  onChoose,
  onPantry,
}: {
  line: RunLine;
  ticked: TickedLine | null;
  naming: boolean;
  open: boolean;
  choosing: boolean;
  pantries: readonly Pantry[];
  name: string | undefined;
  onTick: () => void;
  onOpen: () => void;
  onName: (text: string) => void;
  onStep: (delta: 1 | -1) => void;
  onPrice: (text: string) => void;
  onChoose: () => void;
  onPantry: (key: string) => void;
}) {
  const on = ticked !== null;
  const shown = (on ? ticked.name : "") || receiptLineName(line);
  const qty = on ? ticked.step.words : receiptQuantity(line);
  const price = on ? (ticked.priceMinor !== null ? `${ticked.prefix}${ticked.priceText}` : "") : (receiptPrice(line) ?? "");
  const chip = on ? ticked.pantryLabel : receiptPantryLabel(line);
  const editing = on && (open || naming);
  return (
    <li className="list-none">
      <div className="flex min-h-[62px] items-center gap-3 py-1.5">
        <TickButton on={on} label={`${on ? "Untick" : "Tick"} ${shown}`} onClick={onTick} />
        <button
          type="button"
          aria-expanded={editing}
          aria-label={`${shown} · ${qty}${price ? ` · ${price}` : ""} · ${chip} · change`}
          onClick={onOpen}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate font-mono text-[11px] text-muted-foreground">{line.receipt?.text}</span>
            <span className="truncate text-[15px] font-extrabold">
              {shown} <span className="font-semibold text-muted-foreground">· {qty}</span>
            </span>
          </span>
          <span className="max-w-[88px] shrink-0 truncate rounded-[10px] bg-cp-owed-tint px-2 py-0.5 text-[11px] font-extrabold text-cp-owed">{chip}</span>
          <span className="cv-num min-w-12 shrink-0 text-right text-[14px] font-extrabold">{price}</span>
        </button>
      </div>
      {editing && naming ? (
        <div className="pb-2 pl-[52px]">
          <label className="flex h-10 items-center gap-2 rounded-[13px] bg-background px-2.5">
            <span className="text-xs font-normal text-muted-foreground">Name</span>
            <input
              type="text"
              value={name ?? ""}
              onChange={(e) => onName(e.target.value)}
              aria-label={`Name for ${line.receipt?.text ?? "this line"}`}
              aria-invalid={(name ?? "").trim() === ""}
              placeholder="What is it?"
              autoComplete="off"
              maxLength={120}
              className="min-w-0 flex-1 bg-transparent text-[15px] font-extrabold text-foreground outline-none placeholder:font-semibold"
            />
          </label>
        </div>
      ) : null}
      {editing ? (
        <RunLineEditor
          name={shown}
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

/** The result's heading: the chip and "Shopping run". */
export function ReceiptHeading() {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <AiChip label={SCAN_CHIP} />
      <h1 className="min-w-0 truncate text-[22px] font-extrabold">Shopping run</h1>
    </span>
  );
}
