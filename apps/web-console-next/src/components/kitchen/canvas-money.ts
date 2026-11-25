import type { SplitecoExpenseSummary, SplitecoGroupResponse, SplitecoSplitMethod, SplitecoGroupSummary, SplitecoPersonBalance } from "@saas/contracts/spliteco";
import { formatShort, parseMoney } from "@saas/spliteco-ui/money";
import { allocate, receivedRequest, requestsOf, settleGroups, sumOwed, type PaymentRequest, type SettleMethod } from "@saas/spliteco-ui/settle-box";
import { billIconFor, groupIconFor, type FoodIconName } from "./food-icons";

/**
 * Money as the Main board draws it (cookpool-canvas CV-10): the words and the
 * sums only, so each is tested. `canvas-money-ui.tsx` draws them. The writes
 * are the shared settle box's (`@saas/spliteco-ui/settle-box`): settle on
 * trust (TM-14), anyone recording anyone's payment with `fromSubjectId`
 * (TM-20), UPI, Cash and Bank.
 */

export type MoneyList = "people" | "groups";
export type MoneyTone = "get" | "owe" | "plain";

const toneOf = (minor: number): MoneyTone => (minor > 0 ? "get" : minor < 0 ? "owe" : "plain");

/** The currency most of your money is in: the card adds up that one. */
export function mainCurrency(groups: readonly Pick<SplitecoGroupSummary, "currency">[]): string {
  const n = new Map<string, number>();
  for (const g of groups) n.set(g.currency, (n.get(g.currency) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "INR";
}

export interface BalanceCardView {
  label: string;
  net: string;
  get: string;
  owe: string;
  /** Money in other currencies, never added in: "Also $12 in Trek". */
  also: string | null;
}

/** The balance card: OVERALL, YOU GET BACK ₹1,940, then YOU GET and YOU OWE, from everyone's balances in one currency. */
export function balanceCard(people: readonly Pick<SplitecoPersonBalance, "balances">[], currency: string): BalanceCardView {
  let get = 0;
  let owe = 0;
  const other = new Map<string, number>();
  for (const p of people) {
    for (const b of p.balances) {
      if (b.currency !== currency) {
        other.set(b.currency, (other.get(b.currency) ?? 0) + b.amountMinor);
        continue;
      }
      if (b.amountMinor > 0) get += b.amountMinor;
      else owe -= b.amountMinor;
    }
  }
  const net = get - owe;
  const also = [...other].filter(([, v]) => v !== 0).map(([c, v]) => `${v > 0 ? "+" : "−"}${formatShort(Math.abs(v), c)}`);
  return {
    label: net > 0 ? "OVERALL, YOU GET BACK" : net < 0 ? "OVERALL, YOU OWE" : "OVERALL, ALL SETTLED",
    net: formatShort(Math.abs(net), currency),
    get: formatShort(get, currency),
    owe: formatShort(owe, currency),
    also: also.length ? `Also ${also.join(" · ")}` : null,
  };
}

/** One row of People or Groups: the board's 48 tile, name and caption, and the amount with its word. */
export interface MoneyRowView {
  id: string;
  name: string;
  sub: string;
  amount: string;
  word: string;
  tone: MoneyTone;
  /** A group's food icon; a person has their initial. */
  icon: FoodIconName | null;
}

const word = (minor: number) => (minor > 0 ? "gets you" : minor < 0 ? "you owe" : "settled");

/** A person's first balance (one currency each, most of the time) is their row's amount. */
function personNet(p: Pick<SplitecoPersonBalance, "balances">): { minor: number; currency: string } {
  const b = p.balances.find((x) => x.amountMinor !== 0) ?? p.balances[0];
  return b ? { minor: b.amountMinor, currency: b.currency } : { minor: 0, currency: "INR" };
}

/** People: who you split with, the caption the groups behind it ("Flat 4B", "All settled"). */
export function personRows(people: readonly SplitecoPersonBalance[]): MoneyRowView[] {
  return people.map((p) => {
    const net = personNet(p);
    const where = p.groups.filter((g) => g.amountMinor !== 0).map((g) => g.groupName);
    return {
      id: p.subjectId,
      name: p.name?.trim() || "Someone",
      sub: net.minor === 0 ? "All settled" : where.slice(0, 2).join(", ") || "Outside groups",
      amount: net.minor ? formatShort(Math.abs(net.minor), net.currency) : "",
      word: word(net.minor),
      tone: toneOf(net.minor),
      icon: null,
    };
  });
}

/** "1 person", "4 people". */
export const peopleWord = (n: number) => (n === 1 ? "1 person" : `${n} people`);

/** Groups: each group you are in, "4 people · kitchen" for one made in Cookpool. */
export function groupRows(groups: readonly SplitecoGroupSummary[]): MoneyRowView[] {
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    sub: peopleWord(g.memberCount) + (g.madeIn === "cookpool" ? " · kitchen" : ""),
    amount: g.myBalanceMinor ? formatShort(Math.abs(g.myBalanceMinor), g.currency) : "",
    word: word(g.myBalanceMinor),
    tone: toneOf(g.myBalanceMinor),
    icon: groupIconFor(g.name),
  }));
}

/** A person's page head: the amount big, and the word under it ("gets you", "you owe", "settled"). */
export function personHead(p: SplitecoPersonBalance): { name: string; amount: string; word: string; tone: MoneyTone; second: "Remind" | "Later" } {
  const net = personNet(p);
  return { name: p.name?.trim() || "Someone", amount: formatShort(Math.abs(net.minor), net.currency), word: word(net.minor), tone: toneOf(net.minor), second: net.minor < 0 ? "Later" : "Remind" };
}

/** What sits behind a person's balance, one line per group: "Flat 4B · they owe you". */
export function personLines(p: SplitecoPersonBalance): { id: string; name: string; when: string; amount: string; icon: FoodIconName }[] {
  return p.groups
    .filter((g) => g.amountMinor !== 0)
    .map((g) => ({ id: g.groupId, name: g.groupName, when: g.amountMinor > 0 ? "they owe you" : "you owe", amount: formatShort(Math.abs(g.amountMinor), g.currency), icon: groupIconFor(g.groupName) }));
}

/** A group's head: your balance there. */
export function groupHead(g: SplitecoGroupSummary): { amount: string; word: string; tone: MoneyTone } {
  return { amount: formatShort(Math.abs(g.myBalanceMinor), g.currency), word: word(g.myBalanceMinor), tone: toneOf(g.myBalanceMinor) };
}

// ── Settle up ───────────────────────────────────────────────

/** "You" for the signed-in person, else their name. */
export function nameIn(names: ReadonlyMap<string, string | null>, id: string, meId: string | null): string {
  if (id === meId) return "You";
  return names.get(id)?.trim() || "Someone";
}

export function namesOf(detail: Pick<SplitecoGroupResponse, "members" | "people">): Map<string, string | null> {
  return new Map([...detail.members, ...detail.people].map((p) => [p.subjectId, p.name] as const));
}

/** The settle screen's subtitle: "Flat 4B · debts simplified" or "· who owes whom", as the group is set. */
export function settleSubtitle(groupName: string, simplify: boolean): string {
  return `${groupName} · ${simplify ? "debts simplified" : "who owes whom"}`;
}

export interface PairRow {
  key: string;
  fromId: string;
  toId: string;
  from: string;
  to: string;
  text: string;
  sub: string;
  amount: string;
  amountMinor: number;
  tone: MoneyTone;
}

/** A suggested payment: "You pay Joel" (you owe), "Anu pays you" (owes you), "Joel pays Anu". */
export function pairRow(line: { fromSubjectId: string; toSubjectId: string; amountMinor: number }, names: ReadonlyMap<string, string | null>, meId: string | null, currency: string): PairRow {
  const from = nameIn(names, line.fromSubjectId, meId);
  const to = nameIn(names, line.toSubjectId, meId);
  const mine = line.fromSubjectId === meId;
  return {
    key: `${line.fromSubjectId}:${line.toSubjectId}`,
    fromId: line.fromSubjectId,
    toId: line.toSubjectId,
    from,
    to,
    text: mine ? `You pay ${to}` : line.toSubjectId === meId ? `${from} pays you` : `${from} pays ${to}`,
    sub: mine ? "you owe" : "owes you",
    amount: formatShort(line.amountMinor, currency),
    amountMinor: line.amountMinor,
    tone: mine ? "owe" : "get",
  };
}

/** The group's plan (simplified or pair by pair, as the group is set), YOURS first, then OTHERS IN THE GROUP. */
export function settleRows(detail: Pick<SplitecoGroupResponse, "plan" | "members" | "people" | "group">, meId: string | null): { mine: PairRow[]; others: PairRow[] } {
  const names = namesOf(detail);
  const rows = detail.plan.filter((l) => l.amountMinor > 0).map((l) => pairRow(l, names, meId, detail.group.currency));
  return { mine: rows.filter((r) => r.fromId === meId || r.toId === meId), others: rows.filter((r) => r.fromId !== meId && r.toId !== meId) };
}

/** What `from` owes `to` in a group's plan. */
export function owedIn(plan: readonly { fromSubjectId: string; toSubjectId: string; amountMinor: number }[], from: string, to: string): number {
  return plan.find((l) => l.fromSubjectId === from && l.toSubjectId === to)?.amountMinor ?? 0;
}

/** What `from` owes `to` across a person's groups (you and them only). */
export function owedWith(person: SplitecoPersonBalance, meId: string, from: string, to: string, currency: string): number {
  if (from === meId && to === person.subjectId) return sumOwed(settleGroups(person, "pay", currency));
  if (from === person.subjectId && to === meId) return sumOwed(settleGroups(person, "got", currency));
  return 0;
}

/** The amount typed, in minor units: digits and one point. */
export const amountMinorOf = (text: string): number => parseMoney(text) ?? 0;
export const cleanAmount = (text: string) => text.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 9);
export const amountText = (minor: number) => (minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2));

/** The line under the amount: what is still owed, "✓ Clears it", or that it flips who owes. */
export function payHint(input: { from: string; to: string; owedMinor: number; amountMinor: number; currency: string }): { text: string; tone: MoneyTone } {
  const { from, to, owedMinor: owed, amountMinor: amt, currency } = input;
  const m = (n: number) => formatShort(n, currency);
  if (!owed) return { text: from === "You" ? `You don’t owe ${to} here` : `${from} doesn’t owe ${to === "You" ? "you" : to} here`, tone: "plain" };
  if (!amt) return { text: `${from === "You" ? "You owe" : `${from} owes`} ${m(owed)}`, tone: "plain" };
  if (amt < owed) return { text: `${m(owed - amt)} still owed after this`, tone: "plain" };
  if (amt === owed) return { text: "✓ Clears it", tone: "get" };
  return { text: `${m(amt - owed)} extra · flips who owes`, tone: "plain" };
}

export const METHODS: ReadonlyArray<{ value: SettleMethod; label: string }> = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
];

/** The button: "Type an amount", "Pick two people", "Pay ₹220 with UPI" (`upiApp`: UPI from you to someone with an ID), "I paid ₹220" (back from UPI), "Record ₹600 · Cash". */
export function saveLabel(input: { amountMinor: number; same: boolean; method: SettleMethod; upiApp: boolean; upiOpened: boolean; currency: string }): string {
  if (!(input.amountMinor > 0)) return "Type an amount";
  if (input.same) return "Pick two people";
  const m = formatShort(input.amountMinor, input.currency);
  if (input.upiApp) return input.upiOpened ? `I paid ${m}` : `Pay ${m} with UPI`;
  return `Record ${m} · ${METHODS.find((x) => x.value === input.method)?.label ?? "Cash"}`;
}

/** The toast once it is recorded: "You paid Joel ₹220", "Anu paid you ₹600", "Anu paid Joel ₹150". */
export function paidToast(from: string, to: string, amountMinor: number, currency: string): string {
  const m = formatShort(amountMinor, currency);
  return from === "You" ? `You paid ${to} ${m}` : to === "You" ? `${from} paid you ${m}` : `${from} paid ${to} ${m}`;
}

/**
 * The records a payment in one group makes: one settlement, on trust. Someone
 * else's payment (or one made to you) names who paid (TM-20, `onBehalf`).
 */
export function groupPayment(groupId: string, fromId: string, toId: string, amountMinor: number, method: SettleMethod, meId: string, note: string): PaymentRequest[] {
  return [{ groupId, fromSubjectId: fromId, toSubjectId: toId, amountMinor, method, note: note.trim() || null, ...(fromId !== meId ? { onBehalf: true as const } : {}) }];
}

/**
 * The records a payment with one person makes across your groups: what you
 * paid them is spread Kitchen first, a record per group (anything over what is
 * owed goes on the first); what they paid you is one received payment that
 * Spliteco spreads itself.
 */
export function personPayment(person: SplitecoPersonBalance, meId: string, fromId: string, amountMinor: number, method: SettleMethod, currency: string, note: string): PaymentRequest[] {
  const n = note.trim() || null;
  if (fromId === person.subjectId) return [{ ...receivedRequest(person.subjectId, meId, amountMinor, currency, method), note: n }];
  const groups = settleGroups(person, "pay", currency);
  const reqs = requestsOf(allocate(groups, "custom", amountMinor), { fromSubjectId: meId, toSubjectId: person.subjectId }, method).map((r) => ({ ...r, note: n }));
  const extra = amountMinor - reqs.reduce((s, r) => s + r.amountMinor, 0);
  if (extra <= 0) return reqs;
  if (reqs[0]) {
    const first: PaymentRequest = { ...reqs[0], amountMinor: reqs[0].amountMinor + extra };
    delete first.split;
    return [first, ...reqs.slice(1)];
  }
  const any = person.groups.find((g) => g.currency === currency);
  return any ? [{ groupId: any.groupId, fromSubjectId: meId, toSubjectId: person.subjectId, amountMinor, method, note: n }] : [];
}

// ── A person's shared splits (after CV-17: the owner asked to see every split two people share) ──

type SharedExpense = Pick<SplitecoExpenseSummary, "id" | "title" | "groupName" | "kind" | "category" | "method" | "totalMinor" | "currency" | "occurredAt" | "payers" | "splits" | "myNetMinor">;

/** "12 Nov". */
export function shortDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** One shared split's row: its title, the group and day, and where it leaves you: "you lent ₹120" / "you borrowed ₹80". */
export function sharedSplitRows(expenses: readonly SharedExpense[]): { id: string; title: string; sub: string; amount: string; word: string; tone: MoneyTone; icon: FoodIconName }[] {
  return expenses.map((e) => {
    const payment = e.kind === "settlement";
    const net = e.myNetMinor;
    return {
      id: e.id,
      title: payment ? "Payment" : e.title || "Expense",
      sub: `${e.groupName} · ${shortDay(e.occurredAt)}`,
      amount: net === 0 ? formatShort(e.totalMinor, e.currency) : formatShort(Math.abs(net), e.currency),
      word: payment ? (net > 0 ? "you paid" : "you got") : net > 0 ? "you lent" : net < 0 ? "you borrowed" : "not in your share",
      tone: payment || net === 0 ? "plain" : net > 0 ? "get" : "owe",
      icon: payment ? "coins" : billIconFor(e.category ?? e.title),
    };
  });
}

const METHOD_WORD: Record<SplitecoSplitMethod, string> = { equal: "Split equally", exact: "Exact amounts", pct: "By percent", shares: "By shares", adjust: "Adjusted", items: "By items" };

/** One split in full: what, how much, how it was split, who paid and everyone's share. */
export function splitDetail(e: SharedExpense, names: ReadonlyMap<string, string | null>, meId: string | null): {
  title: string; total: string; sub: string; how: string | null;
  paid: { id: string; name: string; amount: string }[];
  shares: { id: string; name: string; amount: string; me: boolean }[];
} {
  return {
    title: e.kind === "settlement" ? "Payment" : e.title || "Expense",
    total: formatShort(e.totalMinor, e.currency),
    sub: `${e.groupName} · ${shortDay(e.occurredAt)}`,
    how: e.method ? METHOD_WORD[e.method] : null,
    paid: e.payers.filter((p) => p.paidMinor !== 0).map((p) => ({ id: p.subjectId, name: nameIn(names, p.subjectId, meId), amount: formatShort(p.paidMinor, e.currency) })),
    shares: e.splits.filter((s) => s.owedMinor !== 0).map((s) => ({ id: s.subjectId, name: nameIn(names, s.subjectId, meId), amount: formatShort(s.owedMinor, e.currency), me: s.subjectId === meId })),
  };
}
