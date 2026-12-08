// The SplitEco tab (cookpool-shared-kitchen KS-9; the prototype's
// renderSplitecoView / computeSplitecoBalances / settleSpliteco), the pure half.
//
// - Balances: every other member of the kitchen's SplitEco group with what
//   they and the caller owe each other (SplitEco's suggested transfers), the
//   two stat cards' totals, and the Pay UPI link (`upi://pay`) to the payee's
//   SplitEco payment handle. Nothing settles here: partner tokens cannot record
//   payments, so Got it (and Pay UPI without a handle) open SplitEco.
// - Activity: Cookpool-made expenses read back from SplitEco, filtered (All
//   activity / You used / Others used) and grouped by date label.

import type { KitchenBalances, KitchenPaymentHandle, KitchenSplitecoActivity } from "@saas/contracts/kitchen";

// ── Balances ──────────────────────────────────────────────────────

export interface SplitecoBalanceRow {
  splitecoUserId: string;
  name: string;
  /** Avatar tone index: the member's place in the group (you are 0). */
  index: number;
  /** In rupees: positive they owe you, negative you owe them, 0 settled. */
  net: number;
  /** Their SplitEco UPI ID, when they set one. */
  upiId: string | null;
}

export interface SplitecoBalancesView {
  rows: SplitecoBalanceRow[];
  owedToYou: number;
  youOwe: number;
  /** "Balances ({n})": rows not settled. */
  openCount: number;
}

const rupees = (minor: number) => Math.round(minor) / 100;
const INR = "INR";

/** Every other member, with their net against you (INR), and the stat cards' totals. */
export function splitecoBalancesView(b: KitchenBalances, handles: readonly KitchenPaymentHandle[] = []): SplitecoBalancesView {
  const upi = new Map(handles.map((h) => [h.splitecoUserId, h.upiId]));
  const net = new Map<string, number>();
  for (const w of b.withYou) {
    if (w.currency !== INR) continue;
    net.set(w.splitecoUserId, (net.get(w.splitecoUserId) ?? 0) + (w.direction === "owes_you" ? w.amountMinor : -w.amountMinor));
  }
  const rows: SplitecoBalanceRow[] = [];
  b.people.forEach((p, index) => {
    if (p.isMe) return;
    rows.push({ splitecoUserId: p.splitecoUserId, name: p.displayName || "Someone", index, net: rupees(net.get(p.splitecoUserId) ?? 0), upiId: upi.get(p.splitecoUserId) ?? null });
  });
  // Someone you settle with who is no longer in the group still shows.
  for (const w of b.withYou) {
    if (w.currency !== INR || rows.some((r) => r.splitecoUserId === w.splitecoUserId)) continue;
    rows.push({ splitecoUserId: w.splitecoUserId, name: w.displayName || "Someone", index: rows.length + 1, net: rupees(net.get(w.splitecoUserId) ?? 0), upiId: upi.get(w.splitecoUserId) ?? null });
  }
  const total = (list: KitchenBalances["youOwe"]) => rupees(list.filter((a) => a.currency === INR).reduce((s, a) => s + a.amountMinor, 0));
  return { rows, owedToYou: total(b.youAreOwed), youOwe: total(b.youOwe), openCount: rows.filter((r) => Math.abs(r.net) >= 0.01).length };
}

/**
 * Cookpool-only balances derived strictly from Cookpool-originated SplitEco expenses (`activity`),
 * excluding any non-Cookpool expenses in the shared SplitEco group (cookpool-clay-kitchen CK-7).
 */
export function cookpoolBalancesView(
  activity: readonly KitchenSplitecoActivity[],
  me: string | null,
  people: readonly Pick<KitchenBalances["people"][number], "splitecoUserId" | "displayName" | "isMe">[] = [],
  handles: readonly KitchenPaymentHandle[] = [],
): SplitecoBalancesView {
  const upi = new Map(handles.map((h) => [h.splitecoUserId, h.upiId]));
  const names = new Map<string, string>();
  for (const p of people) names.set(p.splitecoUserId, p.displayName || "Someone");

  const netMinor = new Map<string, number>();
  if (me) {
    for (const a of activity) {
      if (a.currency !== INR || a.amountMinor <= 0) continue;
      const totalPaid = a.paidBy.reduce((s, p) => s + p.amountMinor, 0);
      if (totalPaid <= 0) continue;
      for (const p of a.paidBy) {
        if (p.displayName && !names.has(p.splitecoUserId)) names.set(p.splitecoUserId, p.displayName);
      }
      for (const u of a.usedBy) {
        if (u.displayName && !names.has(u.splitecoUserId)) names.set(u.splitecoUserId, u.displayName);
      }
      for (const p of a.paidBy) {
        const share = p.amountMinor / totalPaid;
        for (const u of a.usedBy) {
          if (p.splitecoUserId === u.splitecoUserId) continue;
          const owed = u.amountMinor * share;
          if (p.splitecoUserId === me) {
            netMinor.set(u.splitecoUserId, (netMinor.get(u.splitecoUserId) ?? 0) + owed);
          } else if (u.splitecoUserId === me) {
            netMinor.set(p.splitecoUserId, (netMinor.get(p.splitecoUserId) ?? 0) - owed);
          }
        }
      }
    }
  }

  const rows: SplitecoBalanceRow[] = [];
  const seen = new Set<string>();
  people.forEach((p, index) => {
    if (p.isMe || p.splitecoUserId === me) return;
    seen.add(p.splitecoUserId);
    rows.push({
      splitecoUserId: p.splitecoUserId,
      name: p.displayName || "Someone",
      index,
      net: rupees(netMinor.get(p.splitecoUserId) ?? 0),
      upiId: upi.get(p.splitecoUserId) ?? null,
    });
  });
  for (const [id, minor] of netMinor.entries()) {
    if (id === me || seen.has(id)) continue;
    rows.push({
      splitecoUserId: id,
      name: names.get(id) ?? "Someone",
      index: rows.length + 1,
      net: rupees(minor),
      upiId: upi.get(id) ?? null,
    });
  }

  let owedToYou = 0;
  let youOwe = 0;
  for (const r of rows) {
    if (r.net > 0) owedToYou += r.net;
    else if (r.net < 0) youOwe += -r.net;
  }
  owedToYou = Math.round(owedToYou * 100) / 100;
  youOwe = Math.round(youOwe * 100) / 100;
  return {
    rows,
    owedToYou,
    youOwe,
    openCount: rows.filter((r) => Math.abs(r.net) >= 0.01).length,
  };
}

/** What a balance row's button does. */
export type SplitecoSettleAction =
  | { kind: "settled" }
  /** Pay UPI: the payee's handle, the amount owed. */
  | { kind: "pay_upi"; href: string }
  /** You owe someone without a handle: settle in SplitEco. */
  | { kind: "settle_in_spliteco" }
  /** They owe you: Got it opens SplitEco's settle screen. */
  | { kind: "got_it" };

export function settleAction(row: SplitecoBalanceRow): SplitecoSettleAction {
  if (Math.abs(row.net) < 0.01) return { kind: "settled" };
  if (row.net > 0) return { kind: "got_it" };
  return row.upiId ? { kind: "pay_upi", href: upiPayUrl(row.upiId, row.name, -row.net) } : { kind: "settle_in_spliteco" };
}

/** `upi://pay?pa={handle}&pn={name}&am={amount}&cu=INR&tn=Cookpool`. */
export function upiPayUrl(handle: string, name: string, amount: number): string {
  const q = new URLSearchParams({ pa: handle, pn: name, am: amount.toFixed(2), cu: INR, tn: "Cookpool" });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

/** The balance row's subline: "Settled", "Owes you ₹x", "You owe ₹x". */
export function balanceLine(net: number, money: (n: number) => string): string {
  if (Math.abs(net) < 0.01) return "Settled";
  return net > 0 ? `Owes you ${money(net)}` : `You owe ${money(Math.abs(net))}`;
}

// ── Activity ──────────────────────────────────────────────────────

export type SplitecoFilter = "all" | "you_used" | "they_used";

export const SPLITECO_FILTERS: ReadonlyArray<{ id: SplitecoFilter; label: string }> = [
  { id: "all", label: "All activity" },
  { id: "you_used", label: "You used" },
  { id: "they_used", label: "Others used" },
];

const paidBy = (a: KitchenSplitecoActivity, me: string | null) => me !== null && a.paidBy.some((p) => p.splitecoUserId === me);
const usedBy = (a: KitchenSplitecoActivity, who: (id: string) => boolean) => a.usedBy.some((u) => who(u.splitecoUserId));

/** You used: you owe a share of something someone else paid. Others used: someone else owes a share of what you paid. */
export function filterActivity(list: readonly KitchenSplitecoActivity[], me: string | null, filter: SplitecoFilter): KitchenSplitecoActivity[] {
  if (filter === "you_used") return list.filter((a) => usedBy(a, (id) => id === me) && !paidBy(a, me));
  if (filter === "they_used") return list.filter((a) => paidBy(a, me) && usedBy(a, (id) => id !== me));
  return [...list];
}

export interface SplitecoActivityRow {
  id: string;
  title: string;
  /** Whose avatar: the (first) person who used it. */
  user: { splitecoUserId: string | null; name: string };
  /** "{user} used · Paid by {payer}". */
  line: string;
  /** "+₹80.00" (you paid), "-₹80.00" (you used), "₹80.00" otherwise. */
  amount: string;
  tone: "owed" | "owe" | "neutral";
}

/** One activity row's words, from where `me` stands. */
export function activityRow(a: KitchenSplitecoActivity, me: string | null, money: (n: number) => string): SplitecoActivityRow {
  const others = a.usedBy.filter((u) => !a.paidBy.some((p) => p.splitecoUserId === u.splitecoUserId));
  const users = others.length > 0 ? others : a.usedBy;
  const first = users[0] ?? null;
  const userName = first ? first.displayName || "Someone" : "Someone";
  const userLabel = users.length > 1 ? `${userName} +${users.length - 1}` : userName;
  const payer = a.paidBy[0]?.displayName || "Someone";
  const youOwed = paidBy(a, me);
  const youOwe = !youOwed && usedBy(a, (id) => id === me);
  const sign = youOwed ? "+" : youOwe ? "-" : "";
  return {
    id: a.id,
    title: a.title || "Expense",
    user: { splitecoUserId: first?.splitecoUserId ?? null, name: userName },
    line: `${userLabel} used · Paid by ${payer}`,
    amount: `${sign}${money(rupees(a.amountMinor))}`,
    tone: youOwed ? "owed" : youOwe ? "owe" : "neutral",
  };
}

const DAY_MS = 86_400_000;
const dayNumber = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / DAY_MS);

/** "Today", "Yesterday", or "3 Dec" ("3 Dec 2025" in another year), for a YYYY-MM-DD date seen on `now`'s local day. */
export function activityDateLabel(date: string, now: Date): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return "Earlier";
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const diff = dayNumber(now.getFullYear(), now.getMonth(), now.getDate()) - dayNumber(y, mo, d);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo];
  return y === now.getFullYear() ? `${d} ${month}` : `${d} ${month} ${y}`;
}

/** Rows grouped under their date label, newest date first, in the order given within a day. */
export function groupActivity(list: readonly KitchenSplitecoActivity[], now: Date): Array<{ label: string; items: KitchenSplitecoActivity[] }> {
  const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
  const groups: Array<{ label: string; items: KitchenSplitecoActivity[] }> = [];
  for (const a of sorted) {
    const label = activityDateLabel(a.date, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(a);
    else groups.push({ label, items: [a] });
  }
  return groups;
}

/** The kitchen the tab shows: the kept Kitchen choice when it is a group, else the first group. */
export function splitecoKitchen<P extends { kind: string; orgId?: string }>(view: string, pantries: readonly P[] | null | undefined): string | null {
  const groups = (pantries ?? []).filter((p): p is P & { orgId: string } => p.kind === "group" && typeof p.orgId === "string");
  return (groups.find((p) => p.orgId === view) ?? groups[0])?.orgId ?? null;
}
