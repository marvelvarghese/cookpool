/**
 * Pure filtering, date bucketing, and view-model helpers for the Clay Kitchen Activity tab (CK-5).
 * Dependency-free so every rule is unit-testable.
 */

import type { KitchenTxn } from "@saas/contracts/kitchen";
import { memberLabel, type MemberNames } from "./members";
import { agoText } from "./when";

export type CkActivityTypeFilter = "all" | "use" | "add";
export type CkActivityDateFilter = "all" | "Today" | "Yesterday" | "Earlier";
export type CkActivityDateBucket = "Today" | "Yesterday" | "Earlier";

export interface CkActivityEntry {
  id: string;
  type: "use" | "add";
  title: string;
  actorId: string;
  actorName: string;
  actorIndex: number | null;
  isMe: boolean;
  dateLabel: CkActivityDateBucket;
  timeLabel: string;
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
      type,
      title,
      actorId: txn.createdBy,
      actorName,
      actorIndex: ctx.memberIndex.get(txn.createdBy) ?? (isMe ? 0 : null),
      isMe,
      dateLabel: activityDateBucket(txn.occurredAt, ctx.now),
      timeLabel: agoText(txn.occurredAt, ctx.now),
      costRupees: Math.round((Math.abs(txn.totalMinor) / 100) * 100) / 100,
      reversed: txn.reversed,
    });
  }
  return out;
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
