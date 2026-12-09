"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, Home, MapPin, MoveHorizontal, Plus, Search, ShoppingBag, Users, X } from "lucide-react";
import type { Pantry, UseGroupItemRequest, UseItemResponse } from "@saas/contracts/kitchen";
import type { PublicOrganization } from "@saas/contracts/membership";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";
import { recordRecentGroup } from "@/lib/recent-groups";
import { KsItemIcon, KsGlassCard, KsMudSeparator, KsStickyHeader, KsTabScreen, KsSheet, KsSheetHeader, formatINR, ksToast } from "@/components/ks";
import { useStaples } from "./kitchen-staples-data";
import { KITCHEN_VIEW_KEY, shoppingCount } from "./kitchen-staples";
import { useProfile } from "./data";
import { useMemberNames, useMyBalances } from "./people-data";
import { refreshPantry, usePantries, usePantryItems } from "./pantry-data";
import { itemRefOf, pantryKey } from "./pantry";
import { validateGroupName } from "./groups";
import { milliToDecimal } from "./item-use";
import {
  KS_PANTRY_CHIPS,
  KS_SWIPE_LOCK_PX,
  KS_SWIPE_SCROLL_PX,
  ksBaseMilli,
  ksFilterRows,
  ksLowCount,
  ksPantryRow,
  ksPantrySubline,
  ksPickerSubline,
  ksSplitCost,
  ksSwipeView,
  ksUseBase,
  ksUseDefault,
  ksUsePresets,
  ksUseUnits,
  type KsPantryChip,
  type KsPantryRow,
} from "./ks-pantry";

const ACTIVE_KEY = "cookpool.ks.activePantry";

function readActive(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}
function writeActive(key: string) {
  try {
    window.localStorage.setItem(ACTIVE_KEY, key);
    window.localStorage.setItem(KITCHEN_VIEW_KEY, key);
  } catch {
    // Private mode: the choice lasts this visit.
  }
}

/** KS-4's answer to a use (autoSplit), read loosely so this works before it lands. */
type UseAnswer = Pick<UseItemResponse, "autoSplit" | "addedToShopping">;

/** Log a use through the existing item-use API (POST …/items/{itm}/uses), then read the pantry again. */
function useKsUse() {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (row: KsPantryRow, base: number, meId: string | null): Promise<{ ok: true; answer: UseAnswer } | { ok: false; message: string }> => {
      const ref = itemRefOf(row.item);
      const amount = { quantity: milliToDecimal(ksBaseMilli(base)), unit: row.unit };
      const opts = { idempotencyKey: crypto.randomUUID() };
      const r = await wrap(() =>
        ref.kind === "group"
          ? client.kitchen.useGroupItem(ref.orgId, ref.itemId, { ...amount, consumers: meId ? [meId] : [] } satisfies UseGroupItemRequest, opts)
          : client.kitchen.usePersonalItem(ref.itemId, amount, opts),
      );
      refreshPantry(qc, ref.kind === "group" ? ref.orgId : null);
      if (!r.ok) return { ok: false, message: r.error.message };
      return { ok: true, answer: r.data as UseItemResponse };
    },
    [client, qc],
  );
}

/** The Pantry tab (prototype renderPantryView). */
export function KsPantry() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const balances = useMyBalances();
  const pantries = usePantries();
  const staples = useStaples();
  const shopCount = staples.data ? shoppingCount(staples.data) : 0;
  const list = React.useMemo(() => pantries.data ?? [], [pantries.data]);

  const [stored, setStored] = React.useState<string | null>(null);
  React.useEffect(() => setStored(readActive()), []);
  const active: Pantry | null = React.useMemo(() => {
    if (!list.length) return null;
    return list.find((p) => pantryKey(p) === stored) ?? list.find((p) => p.kind === "group") ?? list[0]!;
  }, [list, stored]);
  const activeKey = active ? pantryKey(active) : "personal";
  const choose = (key: string) => {
    writeActive(key);
    setStored(key);
  };

  const memberCount = React.useCallback(
    (p: Pantry) => (p.kind === "personal" ? 1 : (balances.data?.groups.find((g) => g.orgId === p.orgId)?.memberCount ?? null)),
    [balances.data],
  );

  const items = usePantryItems(activeKey, active !== null);
  const rows = React.useMemo(() => (items.data?.items ?? []).map((i) => ksPantryRow(i, { meId, names })), [items.data, meId, names]);

  const [search, setSearch] = React.useState("");
  const [chip, setChip] = React.useState<KsPantryChip>("All");
  const [zone, setZone] = React.useState<"use_first" | "fridge" | "dry" | null>(null);
  const FRIDGE_CATS = React.useMemo(() => new Set(["Produce", "Dairy & Eggs", "Proteins", "Cooked"]), []);
  const DRY_CATS = React.useMemo(() => new Set(["Grains", "Pantry"]), []);
  const useFirstCount = React.useMemo(() => rows.filter((r) => r.low || r.urgent).length, [rows]);
  const fridgeCount = React.useMemo(() => rows.filter((r) => FRIDGE_CATS.has(r.category)).length, [rows, FRIDGE_CATS]);
  const dryCount = React.useMemo(() => rows.filter((r) => DRY_CATS.has(r.category)).length, [rows, DRY_CATS]);

  const shown = React.useMemo(() => {
    const base = ksFilterRows(rows, search, chip);
    if (zone === "use_first") return base.filter((r) => r.low || r.urgent);
    if (zone === "fridge") return base.filter((r) => FRIDGE_CATS.has(r.category));
    if (zone === "dry") return base.filter((r) => DRY_CATS.has(r.category));
    return base;
  }, [rows, search, chip, zone, FRIDGE_CATS, DRY_CATS]);
  const low = ksLowCount(rows);

  const [picker, setPicker] = React.useState(false);
  const [newGroup, setNewGroup] = React.useState(false);
  const [using, setUsing] = React.useState<KsPantryRow | null>(null);
  const justSwiped = React.useRef(false);

  // Keep pathname/params referenced for future deep-link sheets
  void pathname;
  void params;
  const openShop = () => router.push("/shop");

  const logUse = useKsUse();
  const commitSwipe = async (row: KsPantryRow, qty: number) => {
    const r = await logUse(row, qty, meId);
    if (!r.ok) return ksToast(r.message);
    const split = r.answer.autoSplit?.splitAmount ?? (row.mine ? 0 : ksSplitCost(row, qty));
    ksToast(row.mine || split <= 0 ? `Used ${qty} ${row.unit} ${row.name}` : `Used ${qty} ${row.unit} · Split ${formatINR(split, true)}`);
  };

  return (
    <KsTabScreen className="font-ks">
      <KsStickyHeader className="shrink-0 space-y-2 px-4 pb-2 pt-2">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setPicker(true)} className="pressable flex min-w-0 items-center gap-2.5 text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#8C6239] text-white shadow-sm">
              <MapPin className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-ks-display truncate text-base font-extrabold leading-tight text-[#2B2118] ks-dark:text-white">{active?.name ?? "Kitchen"}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[#8C6239]" aria-hidden />
              </div>
              <p className="truncate text-[11px] font-medium text-slate-500 ks-dark:text-slate-400">
                {active ? ksPantrySubline(active, memberCount(active), rows.length) : " "}
              </p>
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={openShop}
              title="Shopping List"
              className="pressable flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-white px-3.5 py-1.5 text-xs font-bold text-[#2B2118] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#8C6239] ks-dark:text-[#C89F7B]" aria-hidden />
              <span>Shop</span>
              {shopCount > 0 ? (
                <span className="flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#8C6239] px-1.5 text-[10px] font-bold tabular-nums text-white">{shopCount}</span>
              ) : null}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={zone === "use_first"}
            onClick={() => setZone((z) => (z === "use_first" ? null : "use_first"))}
            className={cn(
              "pressable rounded-xl bg-[#FFF4F2] px-2.5 py-1.5 text-left transition ks-dark:bg-rose-500/15",
              zone === "use_first" && "ring-2 ring-[#C83E5B]/50",
            )}
          >
            <span className="block text-[10px] font-bold text-[#C83E5B] ks-dark:text-rose-300">Use First</span>
            <span className="mt-0.5 block font-ks-display text-base font-extrabold leading-tight tabular-nums text-[#1E1926] ks-dark:text-white">{useFirstCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={zone === "fridge"}
            onClick={() => setZone((z) => (z === "fridge" ? null : "fridge"))}
            className={cn(
              "pressable rounded-xl bg-[#F0F7FF] px-2.5 py-1.5 text-left transition ks-dark:bg-sky-500/15",
              zone === "fridge" && "ring-2 ring-[#1B7EA8]/50",
            )}
          >
            <span className="block text-[10px] font-bold text-[#1B7EA8] ks-dark:text-sky-300">Fridge</span>
            <span className="mt-0.5 block font-ks-display text-base font-extrabold leading-tight tabular-nums text-[#1E1926] ks-dark:text-white">{fridgeCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={zone === "dry"}
            onClick={() => setZone((z) => (z === "dry" ? null : "dry"))}
            className={cn(
              "pressable rounded-xl bg-[#FFF8EC] px-2.5 py-1.5 text-left transition ks-dark:bg-amber-500/15",
              zone === "dry" && "ring-2 ring-[#B57614]/50",
            )}
          >
            <span className="block text-[10px] font-bold text-[#B57614] ks-dark:text-amber-300">Dry Pantry</span>
            <span className="mt-0.5 block font-ks-display text-base font-extrabold leading-tight tabular-nums text-[#1E1926] ks-dark:text-white">{dryCount}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2 shadow-sm ks-dark:border-white/10 ks-dark:bg-[#1C1612]">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search kitchen"
            placeholder="Search items, tags, or buyer..."
            className="flex-1 bg-transparent text-xs font-medium text-[#2B2118] placeholder-slate-400 focus:outline-none ks-dark:text-white"
          />
          {search ? (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-700">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            {KS_PANTRY_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={chip === c}
                onClick={() => setChip(c)}
                className={cn(
                  "pressable shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                  chip === c
                    ? "bg-[#8C6239] text-white"
                    : "border border-slate-200/70 bg-white text-slate-600 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-slate-300",
                )}
              >
                {c === "Low" ? `Low (${low})` : c}
              </button>
            ))}
          </div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 ks-dark:text-slate-400">
            <MoveHorizontal className="h-3.5 w-3.5 text-[#8C6239]" aria-hidden />
            <span>Swipe right on any item to measure &amp; auto-split</span>
          </p>
        </div>
      </KsStickyHeader>

      <KsMudSeparator />
      <div className="flex-1 divide-y divide-slate-100 bg-white px-5 pb-6 pt-1.5 ks-dark:divide-white/5 ks-dark:bg-[#1C1612]">
        {shown.length ? (
          shown.map((row, idx) => (
            <PantrySwipeRow
              key={row.item.id}
              row={row}
              index={idx}
              personal={active?.kind === "personal"}
              justSwiped={justSwiped}
              onOpen={() => setUsing(row)}
              onCommit={(qty) => void commitSwipe(row, qty)}
            />
          ))
        ) : items.loading && !items.data ? null : (
          <div className="space-y-3 py-12 text-center">
            <div>
              <p className="font-ks-display font-bold text-[#2B2118] ks-dark:text-white">No items here yet</p>
              <p className="mt-1 text-xs text-slate-500 ks-dark:text-slate-400">Tap + Add below to stock this shared kitchen.</p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/add")}
              className="pressable inline-flex items-center gap-1.5 rounded-xl bg-[#4A3728] px-4 py-2 text-xs font-bold text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span>Add items</span>
            </button>
          </div>
        )}
      </div>

      <KitchenPickerSheet
        open={picker}
        onClose={() => setPicker(false)}
        pantries={list}
        activeKey={activeKey}
        memberCount={memberCount}
        onPick={(key) => {
          choose(key);
          setPicker(false);
        }}
        onNew={() => {
          setPicker(false);
          setNewGroup(true);
        }}
      />
      <NewKitchenGroupSheet
        open={newGroup}
        onClose={() => setNewGroup(false)}
        onCreated={(orgId) => {
          choose(orgId);
          setNewGroup(false);
        }}
      />
      <UseItemSheet row={using} meId={meId} names={names} onClose={() => setUsing(null)} />

      {/*
        ── KS-5 MOUNT POINT ──────────────────────────────────────────────
        Scan and Add push `?sheet=scan` / `?sheet=add` (KS_PANTRY_SHEET_PARAM,
        parseKsPantrySheet in ./ks-pantry). KS-5 mounts its Scan and
        Catalogue sheets here, open while the param names them, adding to
        `active` (the kitchen chosen above); closing removes the param.
      */}
    </KsTabScreen>
  );
}

/** One row with swipe-right-to-use (prototype setupPantrySwipeToUse). */
function PantrySwipeRow({
  row,
  index: _index,
  personal,
  justSwiped,
  onOpen,
  onCommit,
}: {
  row: KsPantryRow;
  index: number;
  personal: boolean;
  justSwiped: React.MutableRefObject<boolean>;
  onOpen: () => void;
  onCommit: (qty: number) => void;
}) {
  const card = React.useRef<HTMLDivElement>(null);
  const fill = React.useRef<HTMLDivElement>(null);
  const pill = React.useRef<HTMLDivElement>(null);
  const g = React.useRef({ startX: 0, startY: 0, swiping: false, locked: false, qty: 0 });
  const canSwipe = row.remaining > 0;

  const setPill = (text: string, visible: boolean, cancelled: boolean) => {
    const p = pill.current;
    if (!p) return;
    p.textContent = text;
    p.style.opacity = visible ? "1" : "0";
    p.classList.toggle("bg-slate-500", cancelled);
    p.classList.toggle("bg-[#4A3728]", !cancelled);
    p.classList.toggle("ks-dark:bg-[#9C6644]", !cancelled);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!canSwipe || (e.target as HTMLElement).closest("button")) return;
    g.current = { startX: e.clientX, startY: e.clientY, swiping: true, locked: false, qty: 0 };
    if (fill.current) fill.current.style.transition = "none";
    try {
      card.current?.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be gone.
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s.swiping) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.locked && Math.abs(dy) > KS_SWIPE_SCROLL_PX && Math.abs(dy) > Math.abs(dx)) {
      s.swiping = false;
      return;
    }
    if (!s.locked && dx > KS_SWIPE_LOCK_PX) s.locked = true;
    if (!s.locked) return;
    const view = ksSwipeView(row, dx, card.current?.offsetWidth ?? 0, formatINR);
    const f = fill.current;
    if (view.kind === "cancel") {
      s.qty = 0;
      if (f) {
        f.style.width = "0%";
        f.style.opacity = "0";
      }
      setPill("Cancelled", view.pillVisible, true);
      return;
    }
    if (view.qty !== s.qty && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(6);
      } catch {
        // Not allowed here.
      }
    }
    s.qty = view.qty;
    if (f) {
      f.style.width = `${Math.round(view.ratio * 100)}%`;
      f.style.opacity = "1";
    }
    setPill(view.pill, true, false);
  };
  const finish = () => {
    const s = g.current;
    if (!s.swiping) return;
    s.swiping = false;
    if (s.locked) {
      justSwiped.current = true;
      window.setTimeout(() => {
        justSwiped.current = false;
      }, 140);
    }
    const f = fill.current;
    if (f) {
      f.style.transition = "all 0.22s ease";
      f.style.width = "0%";
      f.style.opacity = "0";
    }
    if (pill.current) pill.current.style.opacity = "0";
    if (s.locked && s.qty > 0) onCommit(s.qty);
  };

  return (
    <div
      ref={card}
      role="button"
      tabIndex={0}
      aria-label={`Use ${row.name}`}
      onClick={() => {
        if (!justSwiped.current) onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      style={{ ["--i" as string]: _index } as React.CSSProperties}
      className="stagger-item relative -mx-2 cursor-pointer touch-pan-y select-none overflow-hidden rounded-xl px-2 py-3 transition-colors hover:bg-slate-50/70 ks-dark:hover:bg-white/5"
    >
      <div
        ref={fill}
        className="pointer-events-none absolute inset-y-0.5 left-0 rounded-xl border-r-2 border-[#8C6239] bg-[#9C6644]/15 transition-opacity duration-150 ks-dark:bg-[#9C6644]/20"
        style={{ width: "0%", opacity: 0 }}
      />
      <div
        ref={pill}
        className="pointer-events-none absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-lg bg-[#4A3728] px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shadow-md transition-opacity duration-150 ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
        style={{ opacity: 0 }}
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <KsItemIcon name={row.name} category={row.category} className="h-9 w-9 rounded-xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-[14px] font-semibold text-[#2B2118] ks-dark:text-white">{row.name}</h3>
              {row.tag ? (
                <span className="rounded bg-[#F5EDE4] px-1.5 py-0.5 text-[9px] font-bold text-[#6F4E37] ks-dark:bg-[#9C6644]/15 ks-dark:text-[#E6CCB2]">{row.tag}</span>
              ) : null}
              {row.low ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" title="Low" /> : null}
            </div>
            <p className="truncate text-[11px] tabular-nums text-slate-500 ks-dark:text-slate-400">
              {personal ? formatINR(row.price) : `${row.buyer} · ${formatINR(row.price)}`}
              {row.useBy ? (
                <>
                  {" · "}
                  <span className={row.urgent ? "font-semibold text-rose-600" : ""}>{row.useBy}</span>
                </>
              ) : null}
              {row.note ? (
                <>
                  {" · "}
                  <span className="italic text-slate-400">{row.note}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="w-20 text-right">
            <span className="block text-xs font-bold tabular-nums text-[#2B2118] ks-dark:text-white">
              {row.remaining} {row.unit}
            </span>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100 ks-dark:bg-white/10">
              <div className={cn("h-full rounded-full", row.low ? "bg-rose-500" : "bg-[#9C6644]")} style={{ width: `${Math.min(100, row.pct)}%` }} />
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="pressable rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 ks-dark:bg-white/10 ks-dark:text-slate-200"
          >
            Use
          </button>
        </div>
      </div>
    </div>
  );
}

/** The kitchen picker (prototype renderSwiggyGroupModal). */
function KitchenPickerSheet({
  open,
  onClose,
  pantries,
  activeKey,
  memberCount,
  onPick,
  onNew,
}: {
  open: boolean;
  onClose: () => void;
  pantries: readonly Pantry[];
  activeKey: string;
  memberCount: (p: Pantry) => number | null;
  onPick: (key: string) => void;
  onNew: () => void;
}) {
  const [q, setQ] = React.useState("");
  React.useEffect(() => {
    if (open) setQ("");
  }, [open]);
  const query = q.toLowerCase().trim();
  const filtered = pantries.filter((p) => !query || p.name.toLowerCase().includes(query));
  return (
    <KsSheet open={open} onClose={onClose} label="Select a Kitchen Group">
      <div className="space-y-4 px-5 pb-6 pt-1">
        <KsSheetHeader title="Select a Kitchen Group" onClose={onClose} />
        <div className="flex items-center gap-2.5 rounded-xl bg-slate-100 px-3.5 py-2.5 ks-dark:bg-white/10">
          <Search className="h-4 w-4 text-slate-400" aria-hidden />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search kitchens"
            placeholder="Search for your flat, villa, or office..."
            className="flex-1 bg-transparent text-sm text-[#2B2118] focus:outline-none ks-dark:text-white"
          />
        </div>
        <div className="no-scrollbar max-h-64 space-y-2 overflow-y-auto">
          {filtered.map((p) => {
            const key = pantryKey(p);
            const isActive = key === activeKey;
            const members = memberCount(p);
            const Icon = (members ?? 1) > 1 ? Users : Home;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onPick(key)}
                className={cn(
                  "pressable flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition",
                  isActive ? "border-[#8C6239] bg-[#F5EDE4]/70 ks-dark:bg-[#9C6644]/15" : "border-slate-200 bg-white ks-dark:border-white/10 ks-dark:bg-white/5",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                      isActive ? "bg-[#8C6239] text-white" : "bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="font-ks-display truncate text-sm font-bold text-[#2B2118] ks-dark:text-white">{p.name}</p>
                    <p className="text-xs text-slate-500 ks-dark:text-slate-400">{ksPickerSubline(p, members)}</p>
                  </div>
                </div>
                {isActive ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#8C6239]" aria-hidden /> : null}
              </button>
            );
          })}
          {filtered.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No matching kitchens</p> : null}
        </div>
        <button
          type="button"
          onClick={onNew}
          className="pressable flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-3.5 text-sm font-bold text-[#6F4E37] ks-dark:border-white/20 ks-dark:text-[#C89F7B]"
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span>Add New Kitchen Group</span>
        </button>
      </div>
    </KsSheet>
  );
}

/** New Kitchen Group (prototype openNewPantryGroupModal): Start a kitchen, which creates its SplitEco group. */
function NewKitchenGroupSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (orgId: string) => void }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) setName("");
  }, [open]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return ksToast("Enter group name");
    const invalid = validateGroupName(trimmed);
    if (invalid) return ksToast(invalid);
    if (busy) return;
    setBusy(true);
    const started = await wrap(() => client.kitchen.startKitchen({ name: trimmed }, { idempotencyKey: crypto.randomUUID() }));
    setBusy(false);
    if (!started.ok) return ksToast(started.error.message);
    const k = started.data.kitchen;
    const org: PublicOrganization = { id: k.id, name: k.name, slug: k.slug, createdAt: k.createdAt };
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => (old ? [...old, org] : [org]));
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: qk.kitchenPantries() });
    void qc.invalidateQueries({ queryKey: qk.kitchenMyBalances() });
    recordRecentGroup(org.slug);
    onCreated(org.id);
    ksToast(`Created "${k.name}"`);
  };

  return (
    <KsSheet open={open} onClose={onClose} label="New Kitchen Group">
      <form
        className="space-y-3 px-5 pb-6 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <KsSheetHeader title="New Kitchen Group" onClose={onClose} />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Group name"
          placeholder="Group name (e.g. Goa Beach House)"
          className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm ks-dark:bg-white/10 ks-dark:text-white"
        />
        <button
          type="submit"
          disabled={busy}
          className="pressable w-full rounded-xl bg-[#4A3728] py-3.5 text-sm font-bold text-white disabled:opacity-60 ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
        >
          Create Kitchen Group
        </button>
      </form>
    </KsSheet>
  );
}

/** The Use sheet (prototype renderUseItemModal / confirmUseAndSplit). */
function UseItemSheet({ row, meId, names, onClose }: { row: KsPantryRow | null; meId: string | null; names: ReadonlyMap<string, string | null | undefined>; onClose: () => void }) {
  const [shown, setShown] = React.useState<KsPantryRow | null>(row);
  const [amount, setAmount] = React.useState(0);
  const [unit, setUnit] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const logUse = useKsUse();

  React.useEffect(() => {
    if (!row) return;
    setShown(row);
    setAmount(ksUseDefault(row));
    setUnit(row.unit);
  }, [row]);

  const r = shown;
  const base = r ? ksUseBase(r, amount, unit) : 0;
  const cost = r ? ksSplitCost(r, base) : 0;

  const confirm = async () => {
    if (!r || busy) return;
    const used = Math.min(r.remaining, Math.max(0.1, base));
    setBusy(true);
    const res = await logUse(r, used, meId);
    setBusy(false);
    onClose();
    if (!res.ok) return ksToast(res.message);
    const split = res.answer.autoSplit;
    const owed = split?.splitAmount ?? cost;
    window.setTimeout(() => {
      ksToast(r.mine || owed <= 0 ? `Used ${amount} ${unit} ${r.name}` : `Used ${r.name} · Auto-split ${formatINR(owed, true)} to ${(split?.owedTo && names.get(split.owedTo)) || r.buyer}`);
    }, 200);
  };

  return (
    <KsSheet open={row !== null} onClose={onClose} label={r ? `Use ${r.name}` : "Use"}>
      {r ? (
        <div className="space-y-4 px-5 pb-6 pt-1">
          <KsSheetHeader
            eyebrow={`${r.mine ? "Your item" : `Bought by ${r.buyer}`} · ${r.remaining} ${r.unit} left`}
            title={`Use ${r.name}`}
            onClose={onClose}
          />
          <div className="grid grid-cols-4 gap-2">
            {ksUsePresets(r).map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setAmount(p.amount);
                  setUnit(p.unit);
                }}
                className={cn(
                  "pressable rounded-xl border py-2.5 text-xs font-bold transition",
                  amount === p.amount && unit === p.unit
                    ? "border-transparent bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                    : "border-slate-200 bg-slate-50 text-slate-700 ks-dark:border-white/10 ks-dark:bg-white/5 ks-dark:text-slate-200",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block rounded-xl bg-slate-100 px-4 py-3 ks-dark:bg-white/10">
              <span className="block text-[10px] font-semibold text-slate-500 ks-dark:text-slate-400">Amount</span>
              <input
                type="number"
                step="any"
                min="0.1"
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                className="font-ks-display w-full bg-transparent text-xl font-bold tabular-nums text-[#2B2118] focus:outline-none ks-dark:text-white"
              />
            </label>
            <label className="block rounded-xl bg-slate-100 px-4 py-3 ks-dark:bg-white/10">
              <span className="block text-[10px] font-semibold text-slate-500 ks-dark:text-slate-400">Measurement</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="font-ks-display w-full bg-transparent text-lg font-bold text-[#2B2118] focus:outline-none ks-dark:text-white"
              >
                {ksUseUnits(r).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <KsGlassCard className="flex items-center justify-between rounded-2xl p-4">
            <div>
              <span className="block text-[11px] font-bold text-[#8C6239] ks-dark:text-[#C89F7B]">Auto-Split on Spliteco</span>
              <span className="text-xs tabular-nums text-slate-500 ks-dark:text-slate-400">
                {Math.round(base)} {r.unit} of {r.total} {r.unit}
              </span>
            </div>
            <div className="text-right">
              <div className="font-ks-display text-2xl font-extrabold tabular-nums text-[#2B2118] ks-dark:text-white">{r.mine ? "₹0" : formatINR(cost, true)}</div>
              <span className="text-[10px] text-slate-400">{r.mine ? "You own this item" : `Owed to ${r.buyer}`}</span>
            </div>
          </KsGlassCard>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="pressable w-full rounded-xl bg-[#4A3728] py-3.5 text-sm font-bold text-white shadow-md disabled:opacity-60 ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
          >
            {r.mine ? "Use from Pantry" : `Use & Auto-Split ${formatINR(cost, true)}`}
          </button>
        </div>
      ) : null}
    </KsSheet>
  );
}
