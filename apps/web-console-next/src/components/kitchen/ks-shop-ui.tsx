"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, PackagePlus } from "lucide-react";
import { KS_SURFACE, KsButton, KsCheckbox, KsGlassCard, KsPressable, KsStickyHeader, KsTabScreen, KsSheet, KsSheetHeader, formatINR, ksStagger, ksToast } from "@/components/ks";
import { cn } from "@/lib/cn";
import { useProfile } from "./data";
import { useMemberNames } from "./people-data";
import { useStaples } from "./kitchen-staples-data";
import { useKitchenView } from "./kitchen-view";
import { toggleGot } from "./shopping-list";
import { useGot, useNeedActions } from "./shopping-list-data";
import { runStartRows, runView } from "./list-run";
import { useListRunSave } from "./list-run-data";
import { onlyPantry, shopView, stockedToast } from "./ks-shop";

/**
 * The Shop tab (cookpool-shared-kitchen KS-8, prototype `renderShopView`): the active kitchen's
 * shopping list with ticks (this device's, shared with the run), Restock & Share, and Bought &
 * Stock — the list run (`useListRunSave`: one purchase, which goes to SplitEco as SX-6 built,
 * each staple's Bought, the lines cleared) — then Pantry. "+ Item" adds to the list.
 */
export function KsShopPage() {
  const router = useRouter();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const staples = useStaples();
  const [view] = useKitchenView();
  const [got, setGot] = useGot();
  const actions = useNeedActions();
  const save = useListRunSave();
  const [adding, setAdding] = React.useState(false);
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const shop = shopView(staples.data, { view, got, meId, names });

  const addItem = () => {
    const n = name.trim();
    if (!n || !shop.pantry) return;
    void actions.add(shop.pantry, { name: n, qtyMilli: null, unit: null }, `${n} · ${shop.kitchen}`);
    setName("");
    setAdding(false);
  };

  const boughtAndStock = () => {
    if (busy || !staples.data || !shop.pantry) return;
    if (shop.checkedCount === 0) return ksToast("Select items first");
    const rows = runStartRows(onlyPantry(staples.data, shop.pantry), got);
    const run = runView({ rows, extras: [], receipt: null, edits: {}, removed: new Set(), adjustIn: false, pantries: staples.data.pantries, meId, names, payer: null });
    if (!run.plan) return ksToast(run.problem ?? "Select items first");
    setBusy(true);
    void save(run.plan, { title: stockedToast(rows.length, shop.kitchen), idempotencyKey: crypto.randomUUID() }).finally(() => setBusy(false));
    router.push("/pantry");
  };

  return (
    <KsTabScreen>
      <KsStickyHeader className="px-5 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <KsPressable
              onClick={() => router.push("/pantry")}
              aria-label="Back to Pantry"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#2B2118] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </KsPressable>
            <div className="min-w-0">
              <h1 className="truncate font-ks-display text-[24px] font-bold leading-tight text-[#2B2118] ks-dark:text-white">Shopping List</h1>
              <p className="truncate text-xs text-slate-500 ks-dark:text-slate-400">Low items &amp; last paid prices</p>
            </div>
          </div>
          <KsPressable
            onClick={() => setAdding(true)}
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#3D2C1E] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
          >
            + Item
          </KsPressable>
        </div>
      </KsStickyHeader>
      <div className="space-y-4 px-5 pb-6 pt-1">

        <KsGlassCard className="flex items-center justify-between gap-3 rounded-2xl p-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6239] ks-dark:text-[#C89F7B]">Restock &amp; Share</span>
            <p className="mt-0.5 font-ks-display text-xl font-extrabold tabular-nums text-[#2B2118] ks-dark:text-white">
              {shop.checkedCount} items · {formatINR(shop.checkedTotal)}
            </p>
            <p className="text-[11px] text-slate-500 ks-dark:text-slate-400">Adds to {shop.kitchen}</p>
          </div>
          <KsPressable
            onClick={boughtAndStock}
            disabled={busy}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#4A3728] px-4 py-3 text-xs font-bold text-white shadow-md ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
          >
            <PackagePlus className="h-4 w-4" />
            <span>Bought &amp; Stock</span>
          </KsPressable>
        </KsGlassCard>

        <div className={cn(KS_SURFACE, "divide-y divide-slate-100 rounded-2xl px-4 shadow-sm ks-dark:divide-white/5")}>
          {shop.rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 ks-dark:text-slate-400">{staples.loading ? "Loading…" : "Nothing to buy"}</p>
          ) : (
            shop.rows.map((item, idx) => (
              <KsPressable
                key={item.key}
                role="checkbox"
                aria-checked={item.checked}
                onClick={() => setGot((g) => toggleGot(g, item.key))}
                style={ksStagger(idx)}
                className="stagger-item flex w-full cursor-pointer items-center justify-between gap-3 py-3.5 text-left"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <KsCheckbox checked={item.checked} />
                  <div className="min-w-0">
                    <p className={cn("truncate text-sm font-semibold", item.checked ? "text-[#2B2118] ks-dark:text-white" : "text-slate-400")}>{item.name}</p>
                    <p className="truncate text-[11px] text-slate-500 ks-dark:text-slate-400">{item.reason}</p>
                  </div>
                </div>
                <span className="font-ks-display text-sm font-bold tabular-nums text-[#2B2118] ks-dark:text-white">
                  {item.lastPriceMinor !== null ? formatINR(item.lastPriceMinor / 100) : "—"}
                </span>
              </KsPressable>
            ))
          )}
        </div>
      </div>

      <KsSheet open={adding} onClose={() => setAdding(false)} label="Add to shopping list">
        <KsSheetHeader title="Add to list" subtitle={`Adds to ${shop.kitchen}'s shopping list`} onClose={() => setAdding(false)} />
        <form
          className="space-y-3 px-5 pb-6"
          onSubmit={(e) => {
            e.preventDefault();
            addItem();
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Item name (e.g. Milk)"
            className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-900 outline-none ks-dark:bg-white/10 ks-dark:text-white"
          />
          <KsButton type="submit" disabled={!name.trim()} className="w-full">
            Add to list
          </KsButton>
        </form>
      </KsSheet>
    </KsTabScreen>
  );
}
