"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import type { Pantry } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { KsItemIcon, KsSearch, KsSheet, KsSheetHeader, ksToast } from "@/components/ks";
import { pantryName } from "@/components/kitchen/kitchen-staples";
import { KS_DRAFT_UNITS, KS_QUICK_TAGS, configureDraft, draftOf, filterCatalogue, type KsAddDraft, type KsDraftUnit } from "./catalogue";
import { useKsAddDrafts, useKsCatalogue, useKsKitchenPeople, type KsAddTarget } from "./data";

export interface KsAddItemSheetProps {
  open: boolean;
  onClose: () => void;
  /** The kitchen being added to; null is your own pantry. */
  kitchen: Pantry | null;
  /** "pantry" (default) creates an item; "list" adds a line to the kitchen's shopping list. */
  target?: KsAddTarget;
  /** Called after a successful add. */
  onAdded?: (name: string) => void;
}

const FIELD = "rounded-xl bg-slate-100 px-3 py-2.5 ks-dark:bg-white/10";
const FIELD_LABEL = "block text-[10px] font-semibold text-slate-500 ks-dark:text-slate-400";
const FIELD_INPUT = "w-full bg-transparent font-ks-display text-base font-bold tabular-nums text-slate-900 focus:outline-none ks-dark:text-white";
const MAIN = "pressable w-full rounded-xl bg-[#0F172A] py-3.5 text-sm font-bold text-white shadow-md disabled:opacity-45 ks-dark:bg-emerald-500 ks-dark:text-slate-950";

/** The catalogue picker and its configure step (prototype openCatalogueAddModal, inventory §3.4–3.5). */
export function KsAddItemSheet({ open, onClose, kitchen, target = "pantry", onAdded }: KsAddItemSheetProps) {
  const name = kitchen ? pantryName(kitchen) : "Mine";
  const shared = kitchen?.kind === "group";
  const [q, setQ] = React.useState("");
  const [draft, setDraft] = React.useState<KsAddDraft | null>(null);
  const [busy, setBusy] = React.useState(false);
  const catalogue = useKsCatalogue(kitchen, open);
  const { meId, people } = useKsKitchenPeople(kitchen);
  const add = useKsAddDrafts(kitchen, target);

  React.useEffect(() => {
    if (open) {
      setQ("");
      setDraft(null);
    }
  }, [open]);

  const filtered = filterCatalogue(catalogue, q);
  const patch = (p: Partial<KsAddDraft>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const commit = async () => {
    if (!draft || !draft.name.trim() || busy) return;
    setBusy(true);
    const r = await add([draft]);
    setBusy(false);
    if (r.added === 0) {
      const e = r.failed[0];
      ksToast(e && !e.ok ? `Couldn't add ${draft.name}: ${e.error.message}` : `Couldn't add ${draft.name}`);
      return;
    }
    ksToast(target === "list" ? `${draft.name} is on the list` : `Added ${draft.name}`);
    onAdded?.(draft.name);
    onClose();
  };

  return (
    <KsSheet open={open} onClose={onClose} label={draft ? draft.name : "Pick Kitchen Item"}>
      {draft ? (
        <div className="space-y-4 px-5 pb-6 pt-1">
          <KsSheetHeader eyebrow={name} title={draft.name} onBack={() => setDraft(null)} onClose={onClose} />

          <div className="grid grid-cols-3 gap-2">
            <div className={FIELD}>
              <label className={FIELD_LABEL} htmlFor="ks-add-qty">Quantity</label>
              <input id="ks-add-qty" type="number" step="any" min="1" value={draft.qty} onChange={(e) => patch({ qty: parseFloat(e.target.value) || 1 })} className={FIELD_INPUT} />
            </div>
            <div className={FIELD}>
              <label className={FIELD_LABEL} htmlFor="ks-add-unit">Unit</label>
              <select id="ks-add-unit" value={draft.unit} onChange={(e) => patch({ unit: e.target.value as KsDraftUnit })} className={FIELD_INPUT}>
                {KS_DRAFT_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className={FIELD}>
              <label className={FIELD_LABEL} htmlFor="ks-add-price">Price (₹)</label>
              <input id="ks-add-price" type="number" step="1" min="0" value={draft.price} onChange={(e) => patch({ price: parseFloat(e.target.value) || 0 })} className={FIELD_INPUT} />
            </div>
          </div>

          {shared && target === "pantry" ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 ks-dark:bg-white/5">
              <label htmlFor="ks-add-buyer" className="text-xs font-semibold text-slate-600 ks-dark:text-slate-300">Bought by</label>
              <select id="ks-add-buyer" value={draft.boughtBy ?? meId ?? ""} onChange={(e) => patch({ boughtBy: e.target.value })} className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none ks-dark:text-white">
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
          ) : null}

          {target === "pantry" ? (
            <>
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Tag (optional)</span>
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  {KS_QUICK_TAGS.map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      aria-pressed={draft.tag === tg}
                      onClick={() => patch({ tag: draft.tag === tg ? "" : tg })}
                      className={cn(
                        "pressable shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                        draft.tag === tg ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                      )}
                    >
                      {tg}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="ks-add-note" className="mb-1 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Note (optional)</label>
                <input
                  id="ks-add-note"
                  type="text"
                  value={draft.note}
                  maxLength={80}
                  onChange={(e) => patch({ note: e.target.value })}
                  placeholder="e.g. For Sunday biryani, save for breakfast..."
                  className="w-full rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:outline-none ks-dark:bg-white/10 ks-dark:text-white"
                />
              </div>
            </>
          ) : null}

          <button type="button" onClick={() => void commit()} disabled={busy || !draft.name.trim()} className={MAIN}>
            {target === "list" ? "Add to Shopping List" : `Add to ${name}`}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5 px-5 pb-6 pt-1">
          <KsSheetHeader eyebrow={target === "list" ? `${name} · Shopping List` : `Adding to ${name}`} title="Pick Kitchen Item" onClose={onClose} />
          <KsSearch value={q} onChange={setQ} placeholder="Search 28+ kitchen staples..." label="Search kitchen staples" />
          <div className="no-scrollbar max-h-72 divide-y divide-slate-100 overflow-y-auto ks-dark:divide-white/5">
            {filtered.map((c) => (
              <button key={c.id} type="button" onClick={() => setDraft(draftOf(c, meId))} className="pressable flex w-full items-center justify-between gap-2 py-2.5 text-left">
                <div className="flex min-w-0 items-center gap-3">
                  <KsItemIcon name={c.name} category={c.category} className="h-8 w-8 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 ks-dark:text-white">{c.name}</p>
                    <p className="text-[11px] text-slate-500 ks-dark:text-slate-400">
                      {c.category} · ~{c.defaultQty} {c.unit}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              </button>
            ))}
            {filtered.length === 0 ? (
              <div className="space-y-2 py-5 text-center">
                <p className="text-xs text-slate-500">Not in catalogue?</p>
                <button type="button" onClick={() => setDraft(configureDraft(q, meId))} className="pressable rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                  Configure &quot;{q}&quot;
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </KsSheet>
  );
}
