"use client";

import * as React from "react";
import type { StaplePantry } from "@saas/contracts/kitchen";
import { UNITS } from "@saas/kitchen-engine/units";
import { foodIconFor, groupIconFor } from "./food-icons";
import { Skeleton } from "@/components/ui/skeleton";
import { CanvasChoiceRows, CanvasFace, CanvasFoodTile, CanvasPanel, CanvasPickRow, CanvasSegmented } from "../canvas/kit";
import { measureEquivalence } from "./measure-box";
import { RowMeasureBox } from "./measure-box-ui";
import { useProfile } from "./data";
import { useBack } from "./back-ui";
import { useMemberNames, useMyRoles } from "./people-data";
import { useStaples } from "./kitchen-staples-data";
import { memberLabel } from "./members";
import { readingText } from "./receipt-run";
import { ReceiptCapture, ReceiptProblem, ReceiptReading } from "./receipt-scan-ui";
import { useReceiptScan } from "./receipt-scan-flow";
import {
  boughtSaveLabel,
  defaultGoesTo,
  extraRow,
  goesToHow,
  rowTag,
  runDests,
  runRows,
  runStartRows,
  runView,
  splitChoices,
  steppedQty,
  type RowEdit,
  type RunRow,
  type RunDest,
  type RunRowView,
  type RunSplit,
} from "./list-run";
import { readGot } from "./shopping-list-data";
import { useListRunSave, useRunCategories } from "./list-run-data";
import { nameKeyOf } from "./restock";
import { pantryName, stapleKey } from "./kitchen-staples";
import { PERSONAL_PANTRY } from "./pantry";
import { shortMoney } from "./from-before";
import type { ListUnit } from "./shopping-list";

/**
 * What did you buy? (cookpool-canvas CV-11, the Main board's "BOUGHT"),
 * `/pantry/run?from=list`: the back and the title, **Scan the receipt** first
 * (AI-8's read; hidden when AI isn't there) and, once read, "Read 6 items ·
 * 3 from your list" with the receipt's one question (Include in item costs?);
 * Add an item; then one card per line (its tile, name and where it came
 * from, the ₹ price, − amount + and the bin); Goes to (one pantry for the
 * run), Paid by, How to split (By who uses it, Equally now, Just me), and
 * "Add 5 items · ₹412" at the bottom, with Undo. The rows ticked on the list
 * start it (none from the +). Pure parts in list-run.ts; the write in
 * list-run-data.ts.
 */
export function ListRun() {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const staples = useStaples();
  const { roles } = useMyRoles();
  const close = useBack();
  const save = useListRunSave();
  const scan = useReceiptScan();
  const [got] = React.useState(() => (typeof window === "undefined" ? [] : readGot()));
  const [edits, setEdits] = React.useState<Readonly<Record<string, RowEdit>>>({});
  const [extras, setExtras] = React.useState<RunRow[]>([]);
  const [removed, setRemoved] = React.useState<ReadonlySet<string>>(new Set());
  const [adjustIn, setAdjustIn] = React.useState(true);
  const [payer, setPayer] = React.useState<string | null>(null);
  const [unitsFor, setUnitsFor] = React.useState<string | null>(null);
  const [goesTo, setGoesTo] = React.useState<string | null>(null);
  const [split, setSplit] = React.useState<RunSplit>("use");
  const [sheet, setSheet] = React.useState<"dest" | "payer" | null>(null);
  // A line's own destination, over the run's Goes to (a run can still go to several pantries).
  const [lineDest, setLineDest] = React.useState<Readonly<Record<string, RunDest>>>({});
  const [destFor, setDestFor] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const idemKey = React.useRef(crypto.randomUUID());
  // The rows are taken once from the first read, so saving (which clears the list) doesn't empty the screen.
  const [start, setStart] = React.useState<RunRow[] | null>(null);
  if (start === null && staples.data) setStart(runStartRows(staples.data, got));

  const pantries = React.useMemo(
    () => (staples.data?.pantries ?? []).filter((p) => p.owner.kind === "personal" || roles.get(p.owner.orgId) !== "viewer"),
    [staples.data, roles],
  );
  const categories = useRunCategories(start ?? []);
  const rows = React.useMemo(() => (start ?? []).map((r) => ({ ...r, category: r.category ?? categories[nameKeyOf(r.name)] ?? null })), [start, categories]);
  const receipt = scan.read && scan.phase === "result" ? scan.read : null;
  const goes = goesTo ?? (start ? defaultGoesTo(start, pantries) : PERSONAL_PANTRY);
  const shown = runRows({ rows, extras, receipt, removed, pantries });
  const all = shown.rows;
  const matchedN = shown.matched.size;
  // The run's Goes to and How to split set every line's destination; the line's own edits (amount, unit, price) stay.
  const eqOffered = all.some((r) => r.origin.kind === "staple" && r.origin.home === goes);
  const how: RunSplit = goes === PERSONAL_PANTRY ? "me" : split === "eq" && !eqOffered ? "use" : split;
  const dests = runDests(all, goes, how);
  const merged = Object.fromEntries(all.map((r) => [r.key, { ...dests[r.key], ...edits[r.key], ...(lineDest[r.key] ? { dest: lineDest[r.key] } : {}) }]));
  const view = runView({ rows, extras, receipt, edits: merged, removed, adjustIn, pantries, meId, names, payer });
  const edit = (key: string, e: RowEdit) => setEdits((x) => ({ ...x, [key]: { ...x[key], ...e } }));

  const addExtra = () => {
    const name = draft.trim();
    setDraft("");
    if (name) setExtras((x) => [...x, extraRow(name.slice(0, 60), x.length)]);
  };
  const finish = () => {
    if (!view.plan) return;
    const word = how === "me" ? " · on you" : how === "eq" ? " · split equally" : " · split as used";
    const title = `${view.count} ${view.count === 1 ? "item" : "items"} in ${pantryLabel(pantries, goes)} · ${shortMoney(view.totalMinor, view.currency)}${word}`;
    void save(view.plan, { title, idempotencyKey: idemKey.current });
    idemKey.current = crypto.randomUUID();
    close();
  };

  if (scan.phase === "capture") return <ReceiptCapture onPhoto={scan.take} onClose={scan.reset} problem={scan.captureProblem} />;
  if (scan.phase === "reading") {
    return (
      <div className="pb-4 min-[900px]:max-w-[640px]">
        <ReceiptReading photoUrl={scan.photoUrl} text={readingText(scan.found)} onCancel={scan.cancel} />
      </div>
    );
  }
  if (scan.phase === "problem" && scan.error) {
    return (
      <div className="pb-4 min-[900px]:max-w-[640px]">
        <ReceiptProblem photoUrl={scan.photoUrl} error={scan.error} onRetake={scan.retake} onByHand={scan.reset} />
      </div>
    );
  }

  const listed = view.sections.flatMap((s) => s.rows);
  const goesName = pantryLabel(pantries, goes);
  const splits = splitChoices({ goesTo: goes, pantries, rows: all, totalMinor: view.totalMinor, currency: view.currency });
  const total = shortMoney(view.totalMinor, view.currency);
  const fromReceipt = new Set(all.filter((r) => r.origin.kind === "receipt").map((r) => r.key));
  const ready = !!view.plan;

  return (
    <div data-cv="bought" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-3.5 pb-36 text-foreground min-[1024px]:grid min-[1024px]:max-w-[1040px] min-[1024px]:grid-cols-[minmax(0,1fr)_380px] min-[1024px]:items-start min-[1024px]:gap-x-8 min-[1024px]:gap-y-5 min-[1024px]:pb-10 min-[1024px]:pt-6">
      <header className="flex items-center gap-3 min-[1024px]:col-span-2">
        <button type="button" onClick={close} aria-label="Back" className="cv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <h1 className="text-[22px] font-extrabold">What did you buy?</h1>
      </header>

      {/* DK-8: from 1024px two columns, the lines | Goes to, Paid by, How to split and the save; below, `contents` keeps the one column. */}
      <div data-bought-col="lines" className="contents min-[1024px]:flex min-[1024px]:min-w-0 min-[1024px]:flex-col min-[1024px]:gap-3.5">
      {view.receipt ? (
        <div className="flex flex-col gap-2">
          <div className="cv-num flex items-center gap-2 rounded-[18px] bg-[hsl(var(--cp-owed-tint))] px-3.5 py-3 text-[13px] font-extrabold text-[hsl(var(--cp-owed))]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6" /></svg>
            <span className="flex-1">Read {matchedN + fromReceipt.size} items · {matchedN} from your list</span>
            <span>{total}</span>
            <button type="button" onClick={scan.open} className="cv-press -my-2 min-h-11 px-1 text-[13px] font-extrabold">Retake</button>
          </div>
          {view.receipt.asks ? (
            <div role="group" aria-labelledby="adj-q" className="flex flex-col gap-2 rounded-[18px] bg-card px-3.5 py-3">
              <span className="text-[13px] font-semibold text-muted-foreground">{view.receipt.adjust}</span>
              <div className="flex items-center gap-2.5">
                <span id="adj-q" className="min-w-0 flex-1 text-[15px] font-extrabold">Include in item costs?</span>
                <div className="w-[132px]">
                  <CanvasSegmented label="Include in item costs?" value={adjustIn ? "yes" : "no"} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} onChange={(v) => setAdjustIn(v === "yes")} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : scan.shows ? (
        <button type="button" onClick={scan.open} data-scan-card="" className="cv-press flex h-24 w-full items-center gap-3.5 rounded-[24px] bg-card px-4 text-left">
          {/* The way in, first and biggest (the Main board's Scan the receipt). */}
          <span aria-hidden="true" className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[20px] bg-[hsl(var(--cp-accent-tint))] text-primary">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2" /><path d="M8 9h8M8 12h8M8 15h5" /></svg>
          </span>
          <span className="flex-1"><span className="block text-[17px] font-extrabold">Scan the receipt</span><span className="block text-[13px] font-semibold text-muted-foreground">Items, amounts and prices fill in</span></span>
        </button>
      ) : null}

      <label className="flex h-[52px] items-center gap-2.5 rounded-[18px] bg-card px-4">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted-foreground"><path d="M12 5v14M5 12h14" /></svg>
        <input
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={60}
          value={draft}
          placeholder="Add an item"
          aria-label="Add an item"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addExtra();
            if (e.key === "Escape") setDraft("");
          }}
          onBlur={addExtra}
          className="min-w-0 flex-1 border-0 bg-transparent text-[16px] font-semibold text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      {start === null ? (
        <div className="space-y-2" aria-hidden>
          <Skeleton className="h-[112px] w-full rounded-[20px]" />
          <Skeleton className="h-[112px] w-full rounded-[20px]" />
        </div>
      ) : listed.length > 0 ? (
        <div className="flex flex-col gap-2">
          {listed.map((r) => (
            <BoughtLine
              key={r.key}
              row={r}
              tag={rowTag(r, fromReceipt.has(r.key))}
              away={lineDest[r.key] ? r.chip : null}
              onDest={() => setDestFor(r.key)}
              unitsOpen={unitsFor === r.key}
              onUnits={() => setUnitsFor((k) => (k === r.key ? null : r.key))}
              onEdit={(e) => {
                edit(r.key, e);
              }}
              onCloseUnits={() => setUnitsFor(null)}
              onRemove={() => setRemoved((x) => new Set([...x, r.key]))}
            />
          ))}
        </div>
      ) : null}
      </div>

      <div data-bought-col="split" className="contents min-[1024px]:sticky min-[1024px]:top-6 min-[1024px]:flex min-[1024px]:flex-col min-[1024px]:gap-3.5">
      <div className="rounded-[22px] bg-card px-3.5 py-1">
        <CanvasPickRow label="Goes to" value={`${goesName} pantry`} status={goesToHow(goes, how)} onClick={() => setSheet("dest")} />
        <CanvasPickRow
          label="Paid by"
          value={view.payer ? memberLabel(view.payer, meId, names) : "You"}
          onClick={view.payers.length > 1 ? () => setSheet("payer") : undefined}
        />
        <div className="flex flex-col gap-1.5 pb-3 pt-2 shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
          <span className="pt-1.5 text-[12px] font-extrabold uppercase text-muted-foreground">How to split</span>
          <div role="radiogroup" aria-label="How to split" className="flex flex-col gap-1.5">
            {splits.map((m) => {
              const on = m.value === how;
              return (
                <button key={m.value} type="button" role="radio" aria-checked={on} onClick={() => setSplit(m.value)} className={`cv-press flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition-colors duration-300 ${on ? "bg-background" : "bg-card"}`}>
                  <span className="flex-1"><span className="block text-[15px] font-extrabold">{m.label}</span><span className="cv-num block text-[12px] font-semibold text-muted-foreground">{m.caption}</span></span>
                  <span aria-hidden="true" className={`flex h-[22px] w-[22px] items-center justify-center rounded-full ${on ? "shadow-[inset_0_0_0_2px_hsl(var(--primary))]" : "shadow-[inset_0_0_0_2px_hsl(var(--cp-line))]"}`}>
                    <span className={`h-[11px] w-[11px] rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(.3,1.4,.5,1)] ${on ? "scale-100" : "scale-0"}`} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* The one button at the bottom, as the board's (no tab bar here). */}
      <div data-toast-above="" className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[480px] flex-col gap-2 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 min-[1024px]:static min-[1024px]:mx-0 min-[1024px]:max-w-none min-[1024px]:bg-transparent min-[1024px]:p-0">
        {view.problem ? <p className="text-center text-[13px] font-semibold text-muted-foreground">{view.problem}</p> : null}
        <button
          type="button"
          onClick={finish}
          aria-disabled={!ready}
          className={`cv-press cv-num h-[58px] w-full rounded-[20px] text-[17px] font-extrabold text-primary-foreground transition-colors duration-300 ${ready ? "bg-primary" : "bg-muted-foreground/40"}`}
        >
          {boughtSaveLabel(view.count, total)}
        </button>
      </div>
      </div>

      <CanvasPanel open={sheet === "dest"} onClose={() => setSheet(null)} title="Goes to">
        <CanvasChoiceRows
          label="Goes to"
          value={goes}
          options={pantries.map((p) => {
            const key = stapleKey(p.owner);
            return { value: key, label: pantryName(p.owner), caption: goesToHow(key, "use"), leading: <CanvasFoodTile name={p.owner.kind === "personal" ? "pot" : groupIconFor(p.owner.name)} size={42} /> };
          })}
          onChange={(k) => {
            setGoesTo(k);
            if (k === PERSONAL_PANTRY) setSplit("me");
            else if (split === "me") setSplit("use");
            setSheet(null);
          }}
        />
      </CanvasPanel>
      <CanvasPanel open={destFor !== null} onClose={() => setDestFor(null)} title="This one goes to">
        {(() => {
          const row = listed.find((x) => x.key === destFor);
          if (!row) return null;
          const cur = row.choices.find((c) => c.on)?.id ?? null;
          return (
            <CanvasChoiceRows
              label={`Where ${row.name} goes`}
              value={cur}
              options={row.choices.map((c) => ({ value: c.id, label: c.label }))}
              onChange={(id) => {
                const c = row.choices.find((x) => x.id === id);
                if (c) setLineDest((x) => ({ ...x, [row.key]: c.dest }));
                setDestFor(null);
              }}
            />
          );
        })()}
        {destFor && lineDest[destFor] ? (
          <button type="button" onClick={() => { setLineDest((x) => { const n = { ...x }; delete n[destFor]; return n; }); setDestFor(null); }} className="cv-press mt-3 h-11 w-full text-[14px] font-extrabold text-primary">
            Same as the run ({pantryLabel(pantries, goes)})
          </button>
        ) : null}
      </CanvasPanel>
      <CanvasPanel open={sheet === "payer"} onClose={() => setSheet(null)} title="Who paid?">
        <CanvasChoiceRows
          label="Who paid?"
          value={view.payer}
          options={view.payers.map((id) => ({ value: id, label: memberLabel(id, meId, names), caption: id === meId ? "You paid" : undefined, leading: <CanvasFace name={memberLabel(id, meId, names)} size={42} me={id === meId} /> }))}
          onChange={(id) => {
            setPayer(id);
            setSheet(null);
          }}
        />
      </CanvasPanel>
    </div>
  );
}

function pantryLabel(pantries: readonly StaplePantry[], key: string): string {
  const p = pantries.find((x) => stapleKey(x.owner) === key);
  return p ? pantryName(p.owner) : "Mine";
}

/** One bought line, the board's: its tile, name and tag, the ₹ price; under it − amount + and the bin. */
function BoughtLine({
  row,
  tag,
  away,
  onDest,
  unitsOpen,
  onUnits,
  onCloseUnits,
  onEdit,
  onRemove,
}: {
  row: RunRowView;
  tag: { text: string; listed: boolean };
  /** Where this line goes when it is not the run's Goes to. */
  away: string | null;
  onDest: () => void;
  unitsOpen: boolean;
  onUnits: () => void;
  onCloseUnits: () => void;
  onEdit: (e: RowEdit) => void;
  onRemove: () => void;
}) {
  const qtyText = `${row.qty.trim() || row.qtyGhost} ${row.unit}`;
  const canOpenUnit = row.units.length > 1 || row.allowCustomMeasures;
  const measureNote =
    row.measures.length === 1
      ? measureEquivalence(row.measures[0]!, row.dimension)
      : row.measures.length > 1
        ? `${row.measures.length} custom measures`
        : null;
  return (
    <div className="cv-rise flex flex-col gap-2.5 rounded-[20px] bg-card px-3 py-2.5">
      <div className="flex items-center gap-3">
        <CanvasFoodTile name={foodIconFor(row.name)} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-extrabold">{row.name}</span>
          <button type="button" onClick={onDest} aria-label={`${tag.text}, where ${row.name} goes: change`} className={`block max-w-full truncate text-left text-[12px] font-bold ${tag.listed ? "text-[hsl(var(--cp-owed))]" : "text-muted-foreground"}`}>
            {tag.text}
            {row.note ? ` · ${row.note}` : ""}
            {away ? <span className="text-primary">{` → ${away}`}</span> : null}
          </button>
          {measureNote ? <span className="block truncate text-[12px] font-semibold text-cp-accent-text">{measureNote}</span> : null}
        </span>
        <label className="flex h-10 w-[92px] shrink-0 items-center gap-0.5 rounded-[13px] bg-background px-2.5">
          <span aria-hidden="true" className="text-[14px] font-extrabold text-muted-foreground">₹</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label={`Price of ${row.name}${!row.matched && row.priceGhost !== "0" ? `, last time ${row.priceGhost}` : ""}`}
            value={row.price}
            placeholder={row.priceGhost}
            onChange={(e) => onEdit({ price: e.target.value.replace(/[^0-9.]/g, "").slice(0, 10) })}
            className="cv-num w-full min-w-0 border-0 bg-transparent text-right text-[16px] font-extrabold text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
      </div>
      <div className="flex items-center gap-2 pl-14">
        <span role="group" aria-label={`Amount of ${row.name}`} className={`flex h-[38px] items-center rounded-[13px] bg-background ${row.qtyInvalid ? "shadow-[inset_0_0_0_2px_hsl(var(--cp-owe))]" : unitsOpen ? "shadow-[inset_0_0_0_2px_hsl(var(--primary))]" : ""}`}>
          <button type="button" aria-label="Less" onClick={() => onEdit({ qty: steppedQty(row.qtyMilli, row.unit, -1) })} className="cv-press h-[38px] w-9 text-[18px] font-extrabold">−</button>
          <button type="button" aria-expanded={unitsOpen} aria-label={`${qtyText}, change the unit`} disabled={!canOpenUnit} onClick={onUnits} className="cv-num min-w-16 px-1 text-center text-[14px] font-extrabold">
            {qtyText}
          </button>
          <button type="button" aria-label="More" onClick={() => onEdit({ qty: steppedQty(row.qtyMilli, row.unit, 1) })} className="cv-press h-[38px] w-9 text-[18px] font-extrabold">+</button>
        </span>
        <span className="flex-1" />
        <button type="button" aria-label={`Remove ${row.name}`} onClick={onRemove} className="cv-press flex h-[38px] w-[38px] items-center justify-center rounded-[13px] text-muted-foreground">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></svg>
        </button>
      </div>
      {unitsOpen ? (
        <div className="-mx-3">
          <RowMeasureBox
            itemName={row.name}
            unit={row.unit}
            units={row.units}
            dimension={row.dimension}
            measures={row.measures}
            allowCustom={row.allowCustomMeasures}
            onPickUnit={(nextUnit) => {
              const nextDim = UNITS[nextUnit].dimension;
              const dropMeasures = nextDim !== row.dimension;
              onEdit({
                unit: nextUnit as ListUnit,
                qty: "",
                ...(dropMeasures ? { measures: [], measuresDimension: nextDim } : {}),
              });
            }}
            onAddMeasure={(input) => onEdit({ measures: [...row.measures, input], measuresDimension: row.dimension })}
            onRemoveMeasure={(one) => onEdit({ measures: row.measures.filter((m) => m.one !== one), measuresDimension: row.dimension })}
            onClose={onCloseUnits}
          />
        </div>
      ) : null}
    </div>
  );
}
