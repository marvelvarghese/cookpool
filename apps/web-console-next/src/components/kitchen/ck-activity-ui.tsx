"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import type { Pantry } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import {
  KsAvatar,
  KsMudSeparator,
  KsPressable,
  KsSheet,
  KsSheetHeader,
  KsStickyHeader,
  KsTabScreen,
  formatINR,
  ksStagger,
  ksToast,
} from "@/components/ks";
import { useProfile } from "./data";
import { useMemberNames } from "./people-data";
import { useMembersOf, usePantries, usePantryItems, refreshPantry } from "./pantry-data";
import { useSplitecoActivity } from "./balances-data";
import { pantryKey } from "./pantry";
import { useKitchenView } from "./kitchen-view";
import { flattenActivity } from "./activity";
import { refreshLedger, useActivityFeed } from "./ledger-data";
import { memberLabel } from "./members";
import {
  countActiveFilters,
  filterActivityEntries,
  groupActivityByDate,
  mergeActivityEntries,
  pantryItemsToActivityEntries,
  splitecoActivityToEntries,
  toActivityEntries,
  type CkActivityDateFilter,
  type CkActivityEntry,
  type CkActivityTypeFilter,
} from "./ck-activity";

const ACTIVE_KEY = "cookpool.ks.activePantry";
const INITIAL_BATCH = 8;
const LOAD_BATCH = 6;

/**
 * The Clay Kitchen Activity tab (cookpool-clay-kitchen CK-5):
 * Searchable, filterable, date-grouped kitchen activity with multi-select delete,
 * cancellable swipe-left-to-delete, and infinite scroll pagination.
 */
export function CkActivityPage() {
  const { client } = useSession();
  const qc = useQueryClient();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const pantries = usePantries();
  const [kitchenView] = useKitchenView();
  const list = React.useMemo(() => pantries.data ?? [], [pantries.data]);

  const active: Pantry | null = React.useMemo(() => {
    if (!list.length) return null;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(ACTIVE_KEY);
    } catch {
      stored = null;
    }
    const target = stored || (kitchenView !== "all" ? kitchenView : null);
    return list.find((p) => pantryKey(p) === target) ?? list.find((p) => p.kind === "group") ?? list[0]!;
  }, [list, kitchenView]);

  const orgId = active?.kind === "group" ? active.orgId : null;
  const activeKey = active ? pantryKey(active) : "personal";
  const feed = useActivityFeed(orgId ?? "");
  const splitecoAct = useSplitecoActivity(orgId ?? "", Boolean(orgId));
  const pantryItems = usePantryItems(activeKey, active !== null);
  const members = useMembersOf(orgId);
  const names = useMemberNames(members.data);

  const memberList = React.useMemo(() => {
    const ids = (members.data ?? []).map((m) => m.subjectId);
    if (meId && !ids.includes(meId)) ids.unshift(meId);
    return ids.map((id, idx) => ({ id, label: id === meId ? "You" : memberLabel(id, meId, names), index: idx }));
  }, [members.data, meId, names]);

  const memberIndex = React.useMemo(() => new Map(memberList.map((m) => [m.id, m.index])), [memberList]);

  const [now] = React.useState(() => new Date());
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<CkActivityTypeFilter>("all");
  const [memberFilter, setMemberFilter] = React.useState<string>("all");
  const [dateFilter, setDateFilter] = React.useState<CkActivityDateFilter>("all");
  const [limit, setLimit] = React.useState(INITIAL_BATCH);
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const justSwipedRef = React.useRef(false);

  const rawTxns = React.useMemo(() => (orgId ? flattenActivity(feed.data?.pages ?? []) : []), [feed.data?.pages, orgId]);
  const allEntries = React.useMemo(() => {
    const ledgerEntries = toActivityEntries(rawTxns, { meId, names, memberIndex, now });
    const spEntries = splitecoActivityToEntries(splitecoAct.data?.activity ?? [], {
      meSplitecoId: splitecoAct.data?.me ?? null,
      now,
    });
    const pantryEntries = pantryItemsToActivityEntries(pantryItems.data?.items ?? [], { meId, names, memberIndex, now });
    return mergeActivityEntries(ledgerEntries, spEntries, pantryEntries).filter((e) => !dismissedIds.includes(e.id));
  }, [dismissedIds, meId, memberIndex, names, now, pantryItems.data?.items, rawTxns, splitecoAct.data?.activity, splitecoAct.data?.me]);

  const filtered = React.useMemo(
    () => filterActivityEntries(allEntries, { typeFilter, memberFilter, dateFilter, search }),
    [allEntries, dateFilter, memberFilter, search, typeFilter],
  );

  const visible = filtered.slice(0, limit);
  const hasMoreLocal = visible.length < filtered.length;
  const hasMoreRemote = Boolean(orgId && feed.hasNextPage);
  const hasMore = hasMoreLocal || hasMoreRemote;
  const groups = React.useMemo(() => groupActivityByDate(visible), [visible]);
  const activeFilterCount = countActiveFilters({ typeFilter, memberFilter, dateFilter });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const reverseEntries = async (ids: string[]) => {
    if (ids.length === 0 || busy) return;
    setBusy(true);
    let reversedCount = 0;
    let hiddenCount = 0;
    let errMsg: string | null = null;
    for (const id of ids) {
      const entry = allEntries.find((e) => e.id === id);
      if (entry?.source === "ledger" && orgId) {
        const r = await wrap(() => client.kitchen.reverseTxn(orgId, id, {}, { idempotencyKey: crypto.randomUUID() }));
        if (r.ok) reversedCount += 1;
        else errMsg = r.error.message;
      } else {
        hiddenCount += 1;
      }
    }
    setBusy(false);
    if (reversedCount > 0 || hiddenCount > 0) {
      setDismissedIds((prev) => [...prev, ...ids]);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      if (orgId && reversedCount > 0) {
        refreshLedger(qc, orgId);
        refreshPantry(qc, orgId);
      }
      const total = reversedCount + hiddenCount;
      ksToast(total === 1 ? "Removed activity entry" : `Removed ${total} activity entries`);
    } else if (errMsg) {
      ksToast(errMsg);
    }
  };

  const loadMore = () => {
    if (hasMoreLocal) {
      setLimit((n) => n + LOAD_BATCH);
    } else if (hasMoreRemote && !feed.isFetchingNextPage) {
      setLimit((n) => n + LOAD_BATCH);
      void feed.fetchNextPage();
    }
  };

  const onListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40 && hasMore) {
      loadMore();
    }
  };

  return (
    <KsTabScreen className="screen-enter">
      <KsStickyHeader className="space-y-2.5 px-5 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-ks-display text-[26px] font-bold leading-tight text-[#2B2118] ks-dark:text-white">Activity</h1>
            <p className="truncate text-xs text-slate-500 ks-dark:text-slate-400">
              {active?.name ?? "Kitchen"} · {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {selectedIds.length > 0 ? (
              <KsPressable
                onClick={() => setSelectedIds([])}
                className="rounded-xl bg-white/90 px-3 py-2 text-[11px] font-bold text-slate-600 shadow-sm ks-dark:bg-white/10 ks-dark:text-slate-300"
              >
                Clear ({selectedIds.length})
              </KsPressable>
            ) : null}
            <KsPressable
              onClick={() => setFilterOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-bold text-[#3D2C1E] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#8C6239] ks-dark:text-[#C89F7B]" aria-hidden />
              <span>Filter</span>
              {activeFilterCount > 0 ? (
                <span className="rounded-full bg-[#8C6239] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </KsPressable>
          </div>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2 rounded-xl border border-white bg-white/95 px-3.5 py-2 shadow-sm ks-dark:border-white/10 ks-dark:bg-[#1C1612]">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(INITIAL_BATCH);
            }}
            aria-label="Search activity"
            placeholder="Search item or person..."
            className="flex-1 bg-transparent text-xs font-medium text-[#2B2118] placeholder-slate-400 focus:outline-none ks-dark:text-white"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("");
                setLimit(INITIAL_BATCH);
              }}
              className="text-slate-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </KsStickyHeader>

      <KsMudSeparator />

      <div className="flex min-h-0 flex-1 flex-col bg-white ks-dark:bg-[#1C1612]">
        <div onScroll={onListScroll} className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-3">
          {pantries.loading || (pantryItems.loading && allEntries.length === 0) ? (
            <p className="py-10 text-center text-xs text-slate-400">Loading activity…</p>
          ) : groups.length > 0 ? (
            groups.map((grp) => (
              <div key={grp.label}>
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {grp.label}
                </span>
                <div className="divide-y divide-[#4A3728]/10 ks-dark:divide-white/10">
                  {grp.items.map((act, idx) => (
                    <ActivitySwipeRow
                      key={act.id}
                      entry={act}
                      index={idx}
                      selected={selectedIds.includes(act.id)}
                      justSwipedRef={justSwipedRef}
                      onToggle={() => toggleSelect(act.id)}
                      onDelete={() => void reverseEntries([act.id])}
                    />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center">
              <p className="font-ks-display font-bold text-[#2B2118] ks-dark:text-white">No matching activity</p>
              <p className="mt-1 text-xs text-slate-500">Try adjusting your filters or search.</p>
            </div>
          )}

          {hasMore ? (
            <div className="pb-4 pt-2 text-center">
              <KsPressable
                onClick={loadMore}
                disabled={feed.isFetchingNextPage}
                className="rounded-full bg-stone-100 px-4 py-2 text-[11px] font-bold text-[#8C6239] ks-dark:bg-white/10 ks-dark:text-[#C89F7B]"
              >
                {feed.isFetchingNextPage
                  ? "Loading more…"
                  : hasMoreLocal
                    ? `Scroll or tap for more (${filtered.length - visible.length} left)`
                    : "Load more activity"}
              </KsPressable>
            </div>
          ) : filtered.length > 0 ? (
            <p className="pb-2 pt-2 text-center text-[11px] text-slate-400">Showing all {filtered.length} entries</p>
          ) : null}
        </div>

        {selectedIds.length > 0 ? (
          <div className="shrink-0 border-t border-stone-100 bg-white px-5 py-3 ks-dark:border-white/10 ks-dark:bg-[#1C1612]">
            <KsPressable
              onClick={() => void reverseEntries(selectedIds)}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-md"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              <span>{busy ? "Deleting…" : `Delete Selected (${selectedIds.length})`}</span>
            </KsPressable>
          </div>
        ) : null}
      </div>

      {/* Filter Activity Modal */}
      <KsSheet open={filterOpen} onClose={() => setFilterOpen(false)} label="Filter Activity">
        <div className="space-y-4 px-5 pb-6 pt-1">
          <KsSheetHeader title="Filter Activity" onClose={() => setFilterOpen(false)} />

          <div>
            <span className="mb-2 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Type</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "use", label: "Usage" },
                  { id: "add", label: "Added" },
                ] as const
              ).map((t) => (
                <KsPressable
                  key={t.id}
                  onClick={() => {
                    setTypeFilter(t.id);
                    setLimit(INITIAL_BATCH);
                  }}
                  className={cn(
                    "rounded-xl py-2.5 text-xs font-bold transition",
                    typeFilter === t.id
                      ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                      : "bg-stone-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                  )}
                >
                  {t.label}
                </KsPressable>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Person</span>
            <div className="flex flex-wrap gap-2">
              <KsPressable
                onClick={() => {
                  setMemberFilter("all");
                  setLimit(INITIAL_BATCH);
                }}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-xs font-bold transition",
                  memberFilter === "all"
                    ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                    : "bg-stone-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                )}
              >
                Everyone
              </KsPressable>
              {memberList.map((m) => (
                <KsPressable
                  key={m.id}
                  onClick={() => {
                    setMemberFilter(m.id);
                    setLimit(INITIAL_BATCH);
                  }}
                  className={cn(
                    "rounded-xl px-3.5 py-2 text-xs font-bold transition",
                    memberFilter === m.id
                      ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                      : "bg-stone-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                  )}
                >
                  {m.label}
                </KsPressable>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Date</span>
            <div className="grid grid-cols-4 gap-2">
              {(["all", "Today", "Yesterday", "Earlier"] as const).map((d) => (
                <KsPressable
                  key={d}
                  onClick={() => {
                    setDateFilter(d);
                    setLimit(INITIAL_BATCH);
                  }}
                  className={cn(
                    "rounded-xl py-2 text-xs font-bold transition",
                    dateFilter === d
                      ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                      : "bg-stone-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                  )}
                >
                  {d === "all" ? "Any" : d}
                </KsPressable>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <KsPressable
              onClick={() => {
                setTypeFilter("all");
                setMemberFilter("all");
                setDateFilter("all");
                setLimit(INITIAL_BATCH);
                setFilterOpen(false);
              }}
              className="rounded-xl bg-stone-100 py-3 text-xs font-bold text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300"
            >
              Reset
            </KsPressable>
            <KsPressable
              onClick={() => setFilterOpen(false)}
              className="rounded-xl bg-[#4A3728] py-3 text-xs font-bold text-white shadow-md ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
            >
              Done
            </KsPressable>
          </div>
        </div>
      </KsSheet>
    </KsTabScreen>
  );
}

/** One activity row with checkbox selection and cancellable swipe-left-to-delete gesture. */
function ActivitySwipeRow({
  entry,
  index,
  selected,
  justSwipedRef,
  onToggle,
  onDelete,
}: {
  entry: CkActivityEntry;
  index: number;
  selected: boolean;
  justSwipedRef: React.MutableRefObject<boolean>;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const fillRef = React.useRef<HTMLDivElement>(null);
  const pillRef = React.useRef<HTMLDivElement>(null);
  const g = React.useRef({ startX: 0, startY: 0, swiping: false, locked: false, shouldDel: false });

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    g.current = { startX: e.clientX, startY: e.clientY, swiping: true, locked: false, shouldDel: false };
    if (fillRef.current) fillRef.current.style.transition = "none";
    try {
      rowRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released.
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s.swiping) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.locked && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      s.swiping = false;
      return;
    }
    if (!s.locked && dx < -12) s.locked = true;
    if (!s.locked) return;

    const fill = fillRef.current;
    const pill = pillRef.current;
    if (!fill || !pill) return;

    if (dx >= -18) {
      s.shouldDel = false;
      fill.style.width = "0%";
      fill.style.opacity = "0";
      pill.style.opacity = dx < -2 ? "1" : "0";
      pill.textContent = "Cancelled";
      pill.classList.add("bg-slate-500");
      pill.classList.remove("bg-rose-600");
      return;
    }

    const width = Math.max(160, (rowRef.current?.offsetWidth ?? 320) * 0.65);
    const ratio = Math.min(1, Math.max(0.08, (Math.abs(dx) - 18) / width));
    s.shouldDel = ratio >= 0.45;
    fill.style.width = `${Math.round(ratio * 100)}%`;
    fill.style.opacity = "1";
    pill.style.opacity = "1";
    pill.textContent = s.shouldDel ? "Release to Delete" : "Swipe to Delete";
    pill.classList.add("bg-rose-600");
    pill.classList.remove("bg-slate-500");
  };

  const finish = () => {
    const s = g.current;
    if (!s.swiping) return;
    s.swiping = false;
    if (s.locked) {
      justSwipedRef.current = true;
      window.setTimeout(() => {
        justSwipedRef.current = false;
      }, 140);
    }
    if (s.locked && s.shouldDel) {
      onDelete();
    }
    if (fillRef.current) {
      fillRef.current.style.transition = "all 0.22s ease";
      fillRef.current.style.width = "0%";
      fillRef.current.style.opacity = "0";
    }
    if (pillRef.current) pillRef.current.style.opacity = "0";
  };

  return (
    <div
      ref={rowRef}
      style={ksStagger(index)}
      onClick={() => {
        if (!justSwipedRef.current) onToggle();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      className={cn(
        "stagger-item relative -mx-2 cursor-pointer touch-pan-y select-none overflow-hidden rounded-xl px-2 py-3 transition-colors",
        selected && "bg-[#F5EDE4]/80 ks-dark:bg-[#9C6644]/15",
      )}
    >
      <div
        ref={fillRef}
        className="pointer-events-none absolute inset-y-0.5 right-0 rounded-xl border-l-2 border-rose-500 bg-rose-500/15 transition-opacity duration-150"
        style={{ width: "0%", opacity: 0 }}
      />
      <div
        ref={pillRef}
        className="pointer-events-none absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-md transition-opacity duration-150"
        style={{ opacity: 0 }}
      >
        Delete
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <KsPressable
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            aria-label={`Select ${entry.title}`}
            aria-pressed={selected}
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-all",
              selected
                ? "bg-[#8C6239] text-white shadow-sm"
                : "border border-stone-200 bg-stone-100 text-transparent ks-dark:border-white/15 ks-dark:bg-white/10",
            )}
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden />
          </KsPressable>
          <KsAvatar name={entry.actorName} index={entry.actorIndex} size="sm" className="h-8 w-8 rounded-xl text-[11px]" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[#2B2118] ks-dark:text-white">
              {entry.actorName} · {entry.title}
            </p>
            <p className="truncate text-[11px] tabular-nums text-slate-500 ks-dark:text-slate-400">
              {entry.timeLabel}
              {entry.costRupees > 0 ? ` · ${formatINR(entry.costRupees, true)}` : ""}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
