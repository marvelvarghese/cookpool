/**
 * Pure filtering, date bucketing, and view-model helpers for the Clay Kitchen Activity tab (CK-5/CK-6).
 * Merges kitchen ledger transactions, SplitEco auto-split activity, and pantry item additions
 * so both personal and shared kitchens always show complete activity.
 */

import type { KitchenItem, KitchenSplitecoActivity, KitchenTxn } from "@saas/contracts/kitchen";
import { memberLabel, type MemberNames } from "./members";
import { agoText } from "./when";

export type CkActivityTypeFilter = "all" | "use" | "add";
export type CkActivityDateFilter = "all" | "Today" | "Yesterday" | "Earlier";
export type CkActivityDateBucket = "Today" | "Yesterday" | "Earlier";
export type CkActivitySource = "ledger" | "spliteco" | "pantry";

export interface CkActivityEntry {
  id: string;
  source: CkActivitySource;
  type: "use" | "add";
  title: string;
  actorId: string;
  actorName: string;
  actorIndex: number | null;
  isMe: boolean;
  dateLabel: CkActivityDateBucket;
  timeLabel: string;
  occurredAtMs: number;
  costRupees: number;
  reversed: boolean;
}

export interface CkActivityFilters {
  typeFilter: CkActivityTypeFilter;
  memberFilter: string;
  dateFilter: CkActivityDateFilter;
  search: string;
}

export function activityDateBucket(iso: string, now: Date): CkActivityDateBucket {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Earlier";
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startEntry = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startEntry) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return "Earlier";
}

function toMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function toActivityEntries(
  txns: readonly KitchenTxn[],
  ctx: {
    meId: string | null;
    names: MemberNames;
    memberIndex: ReadonlyMap<string, number>;
    now: Date;
  },
): CkActivityEntry[] {
  const out: CkActivityEntry[] = [];
  for (const txn of txns) {
    if (txn.kind === "reversal" || txn.reversed) continue;
    const type: "use" | "add" = txn.kind === "expense" ? "add" : "use";
    const isMe = ctx.meId !== null && txn.createdBy === ctx.meId;
    const actorName = isMe ? "You" : memberLabel(txn.createdBy, ctx.meId, ctx.names);
    const title = txn.title?.trim() || (type === "add" ? "Added pantry item" : "Used pantry item");
    out.push({
      id: txn.id,
      source: "ledger",
      type,
      title,
      actorId: txn.createdBy,
      actorName,
      actorIndex: ctx.memberIndex.get(txn.createdBy) ?? (isMe ? 0 : null),
      isMe,
      dateLabel: activityDateBucket(txn.occurredAt, ctx.now),
      timeLabel: agoText(txn.occurredAt, ctx.now),
      occurredAtMs: toMs(txn.occurredAt),
      costRupees: Math.round((Math.abs(txn.totalMinor) / 100) * 100) / 100,
      reversed: txn.reversed,
    });
  }
  return out;
}

export function splitecoActivityToEntries(
  items: readonly KitchenSplitecoActivity[],
  ctx: {
    meSplitecoId: string | null;
    now: Date;
  },
): CkActivityEntry[] {
  return items.map((a, idx) => {
    const others = a.usedBy.filter((u) => !a.paidBy.some((p) => p.splitecoUserId === u.splitecoUserId));
    const firstUser = (others.length > 0 ? others : a.usedBy)[0] ?? a.paidBy[0] ?? null;
    const userId = firstUser?.splitecoUserId ?? `sp_${idx}`;
    const isMe = ctx.meSplitecoId !== null && userId === ctx.meSplitecoId;
    const actorName = isMe ? "You" : firstUser?.displayName || "Member";
    const iso = a.date.includes("T") ? a.date : `${a.date}T12:00:00Z`;
    return {
      id: `sp_${a.id}`,
      source: "spliteco",
      type: "use",
      title: a.title?.trim() || "Shared kitchen split",
      actorId: userId,
      actorName,
      actorIndex: isMe ? 0 : (idx % 4) + 1,
      isMe,
      dateLabel: activityDateBucket(iso, ctx.now),
      timeLabel: agoText(iso, ctx.now),
      occurredAtMs: toMs(iso),
      costRupees: Math.round((Math.abs(a.amountMinor) / 100) * 100) / 100,
      reversed: false,
    };
  });
}

export function pantryItemsToActivityEntries(
  items: readonly KitchenItem[],
  ctx: {
    meId: string | null;
    names: MemberNames;
    memberIndex: ReadonlyMap<string, number>;
    now: Date;
  },
): CkActivityEntry[] {
  return items.map((item) => {
    const actorId = item.paidBy ?? item.createdBy ?? ctx.meId ?? "me";
    const isMe = ctx.meId !== null && actorId === ctx.meId;
    const actorName = isMe ? "You" : memberLabel(actorId, ctx.meId, ctx.names);
    const iso = item.createdAt || item.boughtOn || ctx.now.toISOString();
    const qtyLabel = `${item.qtyBought} ${item.displayUnit}`;
    return {
      id: `pi_${item.id}`,
      source: "pantry",
      type: "add",
      title: `added ${qtyLabel} ${item.name}`,
      actorId,
      actorName,
      actorIndex: ctx.memberIndex.get(actorId) ?? (isMe ? 0 : null),
      isMe,
      dateLabel: activityDateBucket(iso, ctx.now),
      timeLabel: agoText(iso, ctx.now),
      occurredAtMs: toMs(iso),
      costRupees: Math.round((Math.abs(item.priceMinor) / 100) * 100) / 100,
      reversed: false,
    };
  });
}

/** Merge ledger, SplitEco, and pantry addition entries, deduplicated and sorted newest first. */
export function mergeActivityEntries(
  ledger: readonly CkActivityEntry[],
  spliteco: readonly CkActivityEntry[],
  pantryAdds: readonly CkActivityEntry[],
): CkActivityEntry[] {
  const seenIds = new Set<string>();
  const all: CkActivityEntry[] = [];
  for (const list of [ledger, spliteco, pantryAdds]) {
    for (const e of list) {
      if (seenIds.has(e.id)) continue;
      seenIds.add(e.id);
      all.push(e);
    }
  }
  all.sort((a, b) => b.occurredAtMs - a.occurredAtMs);
  return all;
}

export function filterActivityEntries(
  entries: readonly CkActivityEntry[],
  filters: CkActivityFilters,
): CkActivityEntry[] {
  const q = filters.search.trim().toLowerCase();
  return entries.filter((e) => {
    if (filters.typeFilter !== "all" && e.type !== filters.typeFilter) return false;
    if (filters.memberFilter !== "all" && e.actorId !== filters.memberFilter) return false;
    if (filters.dateFilter !== "all" && e.dateLabel !== filters.dateFilter) return false;
    if (q) {
      if (!e.title.toLowerCase().includes(q) && !e.actorName.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

export function countActiveFilters(filters: Pick<CkActivityFilters, "typeFilter" | "memberFilter" | "dateFilter">): number {
  return (
    (filters.typeFilter !== "all" ? 1 : 0) +
    (filters.memberFilter !== "all" ? 1 : 0) +
    (filters.dateFilter !== "all" ? 1 : 0)
  );
}

export function groupActivityByDate(
  entries: readonly CkActivityEntry[],
): Array<{ label: CkActivityDateBucket; items: CkActivityEntry[] }> {
  const order: CkActivityDateBucket[] = ["Today", "Yesterday", "Earlier"];
  const map = new Map<CkActivityDateBucket, CkActivityEntry[]>();
  for (const e of entries) {
    const arr = map.get(e.dateLabel) ?? [];
    arr.push(e);
    map.set(e.dateLabel, arr);
  }
  return order.filter((lbl) => map.has(lbl)).map((lbl) => ({ label: lbl, items: map.get(lbl)! }));
}
