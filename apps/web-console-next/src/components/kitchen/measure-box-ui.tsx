"use client";

import * as React from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import type { KitchenDimension, KitchenMeasure, KitchenMeasureInput } from "@saas/contracts/kitchen";
import type { UnitKey } from "@saas/kitchen-engine/units";
import { cn } from "@/lib/cn";
import { MAX_MEASURES } from "./measures";
import type { AmountUnit } from "./amount-picker";
import {
  UNIT_SUBTITLES,
  customMeasureBases,
  customMeasureExample,
  measureEquivalence,
  measureShortSize,
  readCustomMeasure,
} from "./measure-box";

/**
 * Expanded box-button measurement selectors (replacing small pill chips):
 * - `MeasureAccordionBox`: collapsible box card for Add item (`/pantry/new`),
 *   expanding in-place into unit box tiles, custom measure rows, and inline
 *   custom measure creation.
 * - `RowMeasureBox`: inline expanded box panel beneath a Bought shopping-run
 *   row (`ListRun`), matching its compact horizontal layout while offering
 *   all unit boxes + custom measures.
 * - `SheetMeasureBoxes`: chunky rectangular box-button grid for Kitchen's
 *   `AmountSheet` with an inline expandable `+ Custom measure` box.
 * - `CustomMeasureForm`: dimension-aware creator (`g`/`kg`, `ml`/`L`, `pcs`,
 *   or `[n] [word] in 1 pack`).
 */

/** Kept local (as kitchen-grid-ui does) so AmountSheet stays free of new-home-parts-ui's transitive imports. */
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const FIELD =
  "h-11 min-w-0 rounded-xl border border-border bg-background px-3 text-[15px] font-medium text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

// ── Inline custom measure creator ──────────────────────────────────

export function CustomMeasureForm({
  dimension,
  existing,
  onSave,
  onCancel,
  saveLabel = "Add measure",
  compact = false,
}: {
  dimension: KitchenDimension;
  existing: readonly Pick<KitchenMeasure, "one" | "many">[];
  onSave: (input: KitchenMeasureInput, id: string) => void;
  onCancel: () => void;
  saveLabel?: string;
  compact?: boolean;
}) {
  const bases = customMeasureBases(dimension);
  const example = customMeasureExample(dimension);
  const [word, setWord] = React.useState("");
  const [size, setSize] = React.useState("");
  const [sizeUnit, setSizeUnit] = React.useState(bases[0]!.unit);
  const [tried, setTried] = React.useState(false);

  // Reset selected base unit when the item's dimension changes.
  React.useEffect(() => {
    setSizeUnit(customMeasureBases(dimension)[0]!.unit);
  }, [dimension]);

  const parsed = readCustomMeasure(dimension, word, size, existing, sizeUnit);
  const problem = !parsed.ok && tried ? (parsed.problem ?? "Name the measure") : null;

  const submit = () => {
    setTried(true);
    if (!parsed.ok) return;
    onSave(parsed.input, parsed.id);
    setWord("");
    setSize("");
    setTried(false);
  };

  return (
    <div
      role="group"
      aria-label="New custom measure"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
      className={cn("space-y-2.5 rounded-2xl border border-border bg-card", compact ? "p-3" : "p-3.5")}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-cp-accent-text">New custom measure</span>
        <button
          type="button"
          onClick={onCancel}
          className={cn("min-h-8 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:text-foreground", RING)}
        >
          Cancel
        </button>
      </div>

      {dimension === "pack" ? (
        <div className="flex items-center gap-1.5 text-[15px]">
          <input
            autoFocus
            aria-label="How many in 1 pack"
            inputMode="numeric"
            placeholder={example.size}
            value={size}
            onChange={(e) => setSize(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className={cn(FIELD, "w-20 text-center tabular-nums")}
          />
          <input
            aria-label="Measure name"
            placeholder={example.word}
            maxLength={24}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className={cn(FIELD, "flex-1")}
          />
          <span className="shrink-0 text-sm font-medium text-muted-foreground">in 1 pack</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[15px]">
          <span className="shrink-0 font-medium text-muted-foreground">1</span>
          <input
            autoFocus
            aria-label="Measure name"
            placeholder={example.word}
            maxLength={24}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className={cn(FIELD, "flex-1")}
          />
          <span className="shrink-0 font-medium text-muted-foreground">=</span>
          <input
            aria-label={`How many ${sizeUnit} in one`}
            inputMode="decimal"
            placeholder={example.size}
            value={size}
            onChange={(e) => setSize(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className={cn(FIELD, "w-20 text-center tabular-nums")}
          />
          {bases.length > 1 ? (
            <div role="group" aria-label="Base unit" className="flex shrink-0 rounded-xl bg-muted p-0.5">
              {bases.map((b) => {
                const on = b.unit === sizeUnit;
                return (
                  <button
                    key={b.unit}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSizeUnit(b.unit)}
                    className={cn(
                      "min-h-9 rounded-[10px] px-2.5 text-xs font-bold transition-colors",
                      on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                      RING,
                    )}
                  >
                    {b.unit}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="shrink-0 text-sm font-medium text-muted-foreground">{sizeUnit}</span>
          )}
        </div>
      )}

      {problem ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {problem}
        </p>
      ) : null}

      <button
        type="button"
        onClick={submit}
        className={cn("min-h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90", RING)}
      >
        {saveLabel}
      </button>
    </div>
  );
}

// ── 1. Add item (/pantry/new): Accordion Box ───────────────────────

export function MeasureAccordionBox({
  unit,
  units,
  dimension,
  measures,
  onPickUnit,
  onAddMeasure,
  onRemoveMeasure,
}: {
  unit: UnitKey;
  units: readonly UnitKey[];
  dimension: KitchenDimension;
  measures: readonly KitchenMeasureInput[];
  onPickUnit: (unit: UnitKey) => void;
  onAddMeasure: (input: KitchenMeasureInput) => void;
  onRemoveMeasure: (one: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const panelId = React.useId();

  const handleToggle = () => {
    setOpen((was) => {
      if (was) setAdding(false);
      return !was;
    });
  };

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-cp-card">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Unit: ${unit}, ${open ? "close" : "change"}`}
          onClick={handleToggle}
          className={cn("flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/30", RING, "focus-visible:ring-inset")}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-muted-foreground">Unit &amp; custom measures</span>
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <span className="text-base font-bold text-foreground">{unit}</span>
              <span className="text-xs font-medium text-cp-accent-text">{UNIT_SUBTITLES[unit]}</span>
              {measures.length > 0 ? (
                <span className="text-xs font-medium text-muted-foreground">
                  · {measures.length} custom {measures.length === 1 ? "measure" : "measures"}
                </span>
              ) : null}
            </span>
          </span>
          <span className="flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-cp-accent-tint px-3 text-xs font-bold text-cp-accent-text">
            {open ? "Done" : "Change"}
            <ChevronDown className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} strokeWidth={2.2} aria-hidden />
          </span>
        </button>

        {/* When collapsed, keep attached custom measures visible as clean box rows inside the card (never small chips). */}
        {!open && measures.length > 0 ? (
          <ul aria-label="Custom measures" className="divide-y divide-border/70 border-t border-border/70 bg-background/50">
            {measures.map((m) => (
              <li key={m.one} className="flex min-h-11 items-center justify-between gap-2 px-4 py-1.5">
                <span className="min-w-0 truncate text-sm font-medium text-foreground">{measureEquivalence(m, dimension)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${m.one}`}
                  onClick={() => onRemoveMeasure(m.one)}
                  className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive", RING)}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {open ? (
          <div id={panelId} className="space-y-4 border-t border-border/70 bg-background/60 p-3.5">
            <div className="space-y-2">
              <p className="px-0.5 text-xs font-semibold text-muted-foreground">Standard units</p>
              <div role="radiogroup" aria-label="Units" className="grid grid-cols-5 gap-1.5">
                {units.map((u) => {
                  const on = u === unit;
                  return (
                    <button
                      key={u}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        onPickUnit(u);
                        setAdding(false);
                      }}
                      className={cn(
                        "flex min-h-[50px] flex-col items-center justify-center rounded-xl px-1 py-1.5 transition-colors",
                        on
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "border border-border/70 bg-card text-foreground hover:bg-muted/60",
                        RING,
                      )}
                    >
                      <span className="text-[15px] font-bold leading-tight">{u}</span>
                      <span className={cn("text-[11px] leading-tight", on ? "text-primary-foreground/80" : "text-muted-foreground")}>
                        {UNIT_SUBTITLES[u]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <p className="text-xs font-semibold text-muted-foreground">Custom measures</p>
                <span className="text-xs text-muted-foreground">
                  {measures.length}/{MAX_MEASURES}
                </span>
              </div>

              {measures.length > 0 ? (
                <ul className="space-y-1.5">
                  {measures.map((m) => (
                    <li
                      key={m.one}
                      className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-cp-accent-tint/75 px-3.5 py-2 ring-1 ring-inset ring-primary/25"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-cp-accent-text">
                        {measureEquivalence(m, dimension)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${m.one}`}
                        onClick={() => onRemoveMeasure(m.one)}
                        className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg text-cp-accent-text hover:bg-card/60 hover:text-destructive", RING)}
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {adding ? (
                <CustomMeasureForm
                  dimension={dimension}
                  existing={measures}
                  saveLabel="Add measure"
                  onCancel={() => setAdding(false)}
                  onSave={(input) => {
                    onAddMeasure(input);
                    setAdding(false);
                  }}
                />
              ) : measures.length < MAX_MEASURES ? (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className={cn(
                    "flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-dashed border-primary/40 bg-card/70 px-3.5 text-left text-sm font-semibold text-cp-accent-text transition-colors hover:bg-cp-accent-tint/50",
                    RING,
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
                    Add custom measure
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {dimension === "pack" ? "e.g. 16 slices / pack" : `e.g. 1 ${customMeasureExample(dimension).word}`}
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ── 2. Bought shopping run (ListRun): Row-inline Expanded Box ──────

export function RowMeasureBox<U extends UnitKey>({
  id,
  itemName,
  unit,
  units,
  dimension,
  measures,
  allowCustom,
  onPickUnit,
  onAddMeasure,
  onRemoveMeasure,
  onClose,
}: {
  id?: string;
  itemName: string;
  unit: U;
  units: readonly U[];
  dimension: KitchenDimension;
  measures: readonly KitchenMeasureInput[];
  allowCustom: boolean;
  onPickUnit: (unit: U) => void;
  onAddMeasure: (input: KitchenMeasureInput) => void;
  onRemoveMeasure: (one: string) => void;
  onClose: () => void;
}) {
  const [adding, setAdding] = React.useState(false);

  return (
    <div id={id} className="mx-3 mb-3 space-y-3 rounded-2xl border border-border/80 bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">Unit for {itemName}</span>
        <button
          type="button"
          onClick={onClose}
          className={cn("min-h-8 rounded-lg px-2.5 text-xs font-bold text-cp-accent-text hover:bg-cp-accent-tint/60", RING)}
        >
          Done
        </button>
      </div>

      <div role="radiogroup" aria-label={`Unit for ${itemName}`} className="grid grid-cols-4 gap-1.5 min-[420px]:grid-cols-7">
        {units.map((u) => {
          const on = u === unit;
          return (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                onPickUnit(u);
                setAdding(false);
              }}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center rounded-xl px-1 py-1 text-center transition-colors",
                on ? "bg-primary text-primary-foreground shadow-sm" : "border border-border/70 bg-card text-foreground hover:bg-muted/70",
                RING,
              )}
            >
              <span className="text-sm font-bold leading-tight">{u}</span>
            </button>
          );
        })}
      </div>

      {allowCustom ? (
        <div className="space-y-2 border-t border-border/60 pt-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Custom measures</span>
            <span className="text-xs text-muted-foreground">
              {measures.length}/{MAX_MEASURES}
            </span>
          </div>

          {measures.length > 0 ? (
            <ul className="space-y-1.5">
              {measures.map((m) => (
                <li
                  key={m.one}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-cp-accent-tint/75 px-3 py-1.5 ring-1 ring-inset ring-primary/25"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-cp-accent-text">
                    {measureEquivalence(m, dimension)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${m.one}`}
                    onClick={() => onRemoveMeasure(m.one)}
                    className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg text-cp-accent-text hover:bg-card/60 hover:text-destructive", RING)}
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {adding ? (
            <CustomMeasureForm
              dimension={dimension}
              existing={measures}
              saveLabel="Add measure"
              compact
              onCancel={() => setAdding(false)}
              onSave={(input) => {
                onAddMeasure(input);
                setAdding(false);
              }}
            />
          ) : measures.length < MAX_MEASURES ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={cn(
                "flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-card px-3 text-sm font-semibold text-cp-accent-text transition-colors hover:bg-cp-accent-tint/50",
                RING,
              )}
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} aria-hidden />
              Add custom measure
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ── 3. Kitchen AmountSheet: Tactile Box-Button Selector ────────────

export function SheetMeasureBoxes({
  units,
  selectedId,
  dimension,
  existingMeasures,
  onPick,
  onAddMeasure,
  onRemoveMeasure,
}: {
  units: readonly AmountUnit[];
  selectedId: string;
  dimension: KitchenDimension;
  existingMeasures: readonly KitchenMeasure[];
  onPick: (unitId: string) => void;
  onAddMeasure?: ((input: KitchenMeasureInput, id: string) => void) | null;
  onRemoveMeasure?: ((measure: KitchenMeasure) => void) | null;
}) {
  const [adding, setAdding] = React.useState(false);
  const canAdd = !!onAddMeasure && existingMeasures.length < MAX_MEASURES;

  // Reset inline form if item switches.
  React.useEffect(() => {
    setAdding(false);
  }, [dimension, existingMeasures.length]);

  const subtitleOf = (u: AmountUnit): string => {
    if (u.kind === "measure" && u.measure) return measureShortSize(u.measure, dimension);
    if (u.unit) return UNIT_SUBTITLES[u.unit];
    return "";
  };

  return (
    <div className="mt-5 space-y-2.5">
      <div
        role="radiogroup"
        aria-label="Unit"
        className={cn("grid gap-2", units.length === 1 ? "grid-cols-2" : units.length === 2 ? "grid-cols-2" : "grid-cols-3")}
      >
        {units.map((u) => {
          const on = u.id === selectedId;
          const sub = subtitleOf(u);
          const custom = u.kind === "measure" && u.measure !== null;
          return (
            <div
              key={u.id}
              className={cn(
                "relative flex min-h-[60px] flex-col justify-center rounded-2xl transition-[background-color,box-shadow,color] duration-200",
                on
                  ? "bg-cp-accent-tint text-cp-accent-text ring-2 ring-inset ring-primary"
                  : "bg-background text-foreground hover:bg-muted/70",
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  onPick(u.id);
                  setAdding(false);
                }}
                className={cn("flex h-full w-full flex-col items-start justify-center rounded-2xl px-3.5 py-2 text-left", custom && onRemoveMeasure ? "pr-8" : "", RING)}
              >
                <span className="flex w-full items-center justify-between gap-1">
                  <span className="truncate text-[15px] font-bold leading-tight">{u.one}</span>
                  {on && !custom ? <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.6} aria-hidden /> : null}
                </span>
                {sub ? (
                  <span className={cn("mt-0.5 truncate text-xs font-medium tabular-nums", on ? "text-cp-accent-text/85" : "text-muted-foreground")}>
                    {sub}
                  </span>
                ) : null}
              </button>
              {custom && u.measure && onRemoveMeasure ? (
                <button
                  type="button"
                  aria-label={`Remove ${u.measure.one}`}
                  onClick={() => onRemoveMeasure(u.measure!)}
                  className={cn(
                    "absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-card/80 hover:text-destructive",
                    RING,
                  )}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
          );
        })}

        {canAdd && !adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={cn(
              "flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-dashed border-primary/35 bg-background/60 px-2.5 text-center text-cp-accent-text transition-colors hover:bg-cp-accent-tint/50",
              RING,
            )}
          >
            <span className="flex items-center gap-1 text-sm font-bold leading-tight">
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden />
              Custom
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">Add measure</span>
          </button>
        ) : null}
      </div>

      {canAdd && adding ? (
        <CustomMeasureForm
          dimension={dimension}
          existing={existingMeasures}
          saveLabel="Save and use"
          compact
          onCancel={() => setAdding(false)}
          onSave={(input, id) => {
            onAddMeasure?.(input, id);
            setAdding(false);
          }}
        />
      ) : null}
    </div>
  );
}
