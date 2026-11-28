"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import type { KitchenItem, KitchenStockMove } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { CLOSE_44 } from "./kit";
import { Face, FaceRow, MAIN_BUTTON, MainButtonLabel } from "./faces-ui";
import { faceOrder, toggleFace, whoLine } from "./faces";
import { memberLabel, type MemberNames } from "./members";
import { useEditMove, useMembersOf } from "./pantry-data";
import { useMemberNames } from "./people-data";
import { amountCost, orderConsumers, shareBreakdown, type ShareLine } from "./item-use";
import { formatMinor } from "./money";
import { leftOfBought, pantryLabel, type ItemRef } from "./pantry";
import { AmountPicker } from "./amount-picker-ui";
import { pickWrite, type AmountPick } from "./amount-picker";
import {
  DEFAULT_WEIGHT,
  MIN_WEIGHT,
  editRefusal,
  initialEditPick,
  initialShareState,
  requestWeights,
  restoredPickItem,
  stepWeight,
  weightLabel,
  type ShareMode,
} from "./edit-use";
import { shortMoney } from "./from-before";

const SHEET_CLASS = cn(
  "mx-auto max-h-[92dvh] max-w-xl gap-0 overflow-y-auto rounded-t-[28px] border-x-0 bg-card px-5 pt-2.5 shadow-2xl focus:outline-none",
  "min-[900px]:bottom-6 min-[900px]:rounded-[24px] min-[900px]:border",
);
const SECTION = "text-[15px] font-medium text-foreground";
const STEP_SM =
  "grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cp-accent-tint text-cp-accent-text transition-colors hover:bg-cp-accent-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";

/**
 * Equal | Shares split selector (item-usage-splits IU-1), shared by `UseSheet`
 * and `EditUseSheet`. Hidden when fewer than 2 consumers are selected.
 */
export function ShareSplitControl({
  mode,
  onMode,
  consumers,
  weightsById,
  onWeight,
  lines,
  currency,
  meId,
  names,
}: {
  mode: ShareMode;
  onMode: (next: ShareMode) => void;
  consumers: readonly string[];
  weightsById: Readonly<Record<string, number>>;
  onWeight: (subjectId: string, next: number) => void;
  lines: readonly ShareLine[];
  currency: string;
  meId: string | null;
  names: MemberNames;
}) {
  if (consumers.length < 2) return null;
  const byId = new Map(lines.map((l) => [l.subjectId, l] as const));
  const ordered = faceOrder(consumers, meId, names);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">Split</span>
        <div role="radiogroup" aria-label="Split mode" className="inline-flex rounded-full bg-muted p-0.5">
          {(["equal", "shares"] as const).map((m) => {
            const on = mode === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onMode(m)}
                className={cn(
                  "min-h-8 rounded-full px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "equal" ? "Equal" : "Shares"}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "shares" ? (
        <ul className="divide-y rounded-2xl border bg-background/60">
          {ordered.map((id) => {
            const w = weightsById[id] ?? DEFAULT_WEIGHT;
            const line = byId.get(id);
            const label = memberLabel(id, meId, names);
            return (
              <li key={id} className="flex items-center gap-2.5 px-3 py-2">
                <Face subjectId={id} meId={meId} names={names} className="h-8 w-8 text-xs font-medium" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{label}</p>
                  {line ? (
                    <p className="text-xs tabular-nums text-muted-foreground">{formatMinor(line.amountMinor, currency)}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Less share for ${label}`}
                    disabled={w <= MIN_WEIGHT}
                    onClick={() => onWeight(id, stepWeight(w, -1))}
                    className={STEP_SM}
                  >
                    <Minus className="h-4 w-4" aria-hidden />
                  </button>
                  <span className="min-w-[2.5ch] text-center text-sm font-semibold tabular-nums">
                    {weightLabel(w)}×
                  </span>
                  <button
                    type="button"
                    aria-label={`More share for ${label}`}
                    onClick={() => onWeight(id, stepWeight(w, 1))}
                    className={STEP_SM}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** Target for editing a live `use` move. */
export interface EditUseTarget {
  ref: ItemRef;
  item: KitchenItem;
  move: KitchenStockMove;
}

/**
 * Reusable sheet to edit a live `use` move's amount (unit or custom measure),
 * consumers, and equal/uneven shares (item-usage-splits IU-1). Mounted from
 * Item History in IU-1, Group Activity / Person Why in IU-2, and Money in IU-3.
 */
export function EditUseSheet({
  target,
  onClose,
  meId,
  onSaved,
}: {
  target: EditUseTarget | null;
  onClose: () => void;
  meId: string | null;
  onSaved?: (() => void) | undefined;
}) {
  const last = React.useRef<EditUseTarget | null>(target);
  if (target) last.current = target;
  const shown = target ?? last.current;
  return (
    <Sheet open={target !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent side="bottom" aria-describedby={undefined} className={cn(SHEET_CLASS, CLOSE_44)}>
        <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-border min-[900px]:hidden" />
        {shown ? (
          <EditUseBody key={shown.move.id} target={shown} meId={meId} onClose={onClose} onSaved={onSaved} />
        ) : (
          <SheetTitle className="sr-only">Edit use</SheetTitle>
        )}
        <div aria-hidden className="h-6 shrink-0" />
      </SheetContent>
    </Sheet>
  );
}

function EditUseBody({
  target,
  meId,
  onClose,
  onSaved,
}: {
  target: EditUseTarget;
  meId: string | null;
  onClose: () => void;
  onSaved?: (() => void) | undefined;
}) {
  const { ref, item, move } = target;
  const personal = item.pantry.kind === "personal";
  const orgId = item.pantry.kind === "group" ? item.pantry.orgId : null;
  const members = useMembersOf(orgId);
  const names: MemberNames = useMemberNames(members.data);
  const roster = React.useMemo(() => (orgId && members.data ? members.data.map((m) => m.subjectId) : null), [orgId, members.data]);
  const editMove = useEditMove();
  const { toast } = useToast();

  const restored = React.useMemo(() => restoredPickItem(item, move), [item, move]);
  const startPick = React.useMemo(() => initialEditPick(restored, move), [restored, move]);
  const [pick, setPick] = React.useState<AmountPick>(startPick);

  const initialConsumers = React.useMemo(
    () => (personal ? [] : move.consumers && move.consumers.length > 0 ? [...move.consumers] : [move.actor]),
    [personal, move.consumers, move.actor],
  );
  const [chosen, setChosen] = React.useState<string[]>(initialConsumers);
  const initShares = React.useMemo(() => initialShareState(move), [move]);
  const [shareMode, setShareMode] = React.useState<ShareMode>(initShares.mode);
  const [weightsById, setWeightsById] = React.useState<Record<string, number>>(initShares.weightsById);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const idemKey = React.useRef(crypto.randomUUID());

  const consumers = React.useMemo(
    () => (personal ? [] : orderConsumers(chosen, roster ?? [], meId)),
    [personal, chosen, roster, meId],
  );
  const weights = React.useMemo(
    () => (personal ? null : requestWeights(shareMode, consumers, weightsById)),
    [personal, shareMode, consumers, weightsById],
  );

  const write = React.useMemo(() => pickWrite(restored, pick), [restored, pick]);
  const ready = personal || consumers.length > 0;
  const breakdown = React.useMemo(
    () => (!personal ? shareBreakdown({ item: restored, qtyMilli: write.qtyMilli, consumers, weights, meId, names }) : null),
    [personal, restored, write.qtyMilli, consumers, weights, meId, names],
  );
  const costMinor = amountCost(restored, write.qtyMilli);
  const cost = formatMinor(costMinor, item.currency);
  const whoText =
    personal
      ? null
      : whoLine({
          ids: faceOrder(consumers, meId, names),
          meId,
          names,
          amounts: weights ? null : (breakdown?.lines.map((l) => l.amountMinor) ?? null),
          currency: item.currency,
        });

  const facts = [
    pantryLabel(item.pantry),
    personal ? null : `${memberLabel(item.paidBy, meId, names)} paid ${shortMoney(item.priceMinor, item.currency)}`,
    `${leftOfBought(restored)} available`,
  ]
    .filter(Boolean)
    .join(" · ");

  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const r = await editMove({
      ref,
      item: restored,
      moveId: move.id,
      qtyMilli: write.qtyMilli,
      consumers,
      weights,
      measure: write.measure,
      idempotencyKey: idemKey.current,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.status > 0 && r.status < 500) idemKey.current = crypto.randomUUID();
      setError(editRefusal(r.error, { item: restored, meId, names }));
      return;
    }
    toast({ kind: "success", title: `Updated ${item.name} · ${write.what}` });
    onSaved?.();
    onClose();
  };

  return (
    <div className="flex flex-col gap-4 pt-1">
      <div className="min-w-0 space-y-1 pr-12">
        <SheetTitle className="truncate text-2xl font-medium tracking-[-0.01em]">Edit {item.name}</SheetTitle>
        <p className="text-[13px] font-normal text-muted-foreground">{facts}</p>
      </div>

      <section aria-label="How much" className="space-y-2">
        <h3 className={SECTION}>How much</h3>
        <AmountPicker item={restored} name={item.name} pick={pick} start={startPick} why="Logged" onPick={setPick} />
      </section>

      {personal ? null : (
        <section aria-label="Who had it" className="space-y-3">
          <FaceRow
            legend="Who had it"
            people={roster}
            chosen={new Set(consumers)}
            onToggle={(id) => {
              setChosen([...toggleFace(new Set(consumers), id)]);
              setWeightsById((prev) => (prev[id] ? prev : { ...prev, [id]: DEFAULT_WEIGHT }));
            }}
            meId={meId}
            names={names}
            className="[&>legend]:text-[15px] [&>legend]:font-medium [&>legend]:normal-case [&>legend]:tracking-normal [&>legend]:text-foreground"
          />
          <ShareSplitControl
            mode={shareMode}
            onMode={setShareMode}
            consumers={consumers}
            weightsById={weightsById}
            onWeight={(id, w) => setWeightsById((prev) => ({ ...prev, [id]: w }))}
            lines={breakdown?.lines ?? []}
            currency={item.currency}
            meId={meId}
            names={names}
          />
          {breakdown && breakdown.lines.length > 0 && shareMode === "equal" ? (
            <ul className="space-y-1 rounded-2xl bg-muted/50 px-3.5 py-2.5 text-[13px]">
              {breakdown.lines.map((l) => (
                <li key={l.subjectId} className="flex items-center justify-between gap-2">
                  <span className="truncate text-muted-foreground">{l.text}</span>
                  <span className="shrink-0 font-medium tabular-nums text-foreground">{formatMinor(l.amountMinor, item.currency)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      )}

      {error ? (
        <p role="alert" className="rounded-xl bg-cp-expired-tint p-3 text-sm font-medium text-cp-expired">
          {error}
        </p>
      ) : null}

      <Button type="button" className={MAIN_BUTTON} disabled={!ready || busy} loading={busy} onClick={() => void save()}>
        <MainButtonLabel
          title={!ready ? "Pick who had it" : `Save · ${write.what} · ${cost}`}
          who={ready ? whoText : null}
        />
      </Button>
    </div>
  );
}
