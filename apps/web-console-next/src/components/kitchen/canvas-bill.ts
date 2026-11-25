import type { SplitMode } from "@saas/contracts/kitchen";
import { SPLIT_WAYS, type ExpenseForm, type ExpensePreview } from "./expense-form";
import { parseMinor, parsePercentHundredths } from "./money";
import { shortMoney } from "./from-before";
import { memberLabel, type MemberNames } from "./members";

/**
 * cookpool-canvas CV-11: Paid a bill as the Main board draws it ("ADD grows
 * from the +"): the amount, What was it for?, the In / Paid by / Split rows,
 * the people under them, and the one Save. The pure parts: the Split row's
 * name and status, each person's share line, and the Save label. The maths
 * is `previewExpense`'s (the server's own split).
 */

/** The Split row's name: "Equally", "By exact amounts" … (the board's `methodName`). */
export function methodName(mode: SplitMode | "use"): string {
  if (mode === "use") return "By use · into the pantry";
  return SPLIT_WAYS.find((w) => w.id === mode)?.label ?? "Equally";
}

export interface BillStatus {
  text: string;
  ok: boolean;
}

/**
 * The Split row's status, green when it adds up (the board's `status`):
 * "4 people · ₹150 each", "₹200 left to give", "✓ 100%", "6 shares · ₹100 a share".
 */
export function billStatus(form: ExpenseForm, people: readonly string[], totalMinor: number | null, currency: string): BillStatus {
  const total = totalMinor ?? 0;
  const rs = (m: number) => shortMoney(m, currency);
  if (form.mode === "equal") {
    const k = people.filter((id) => form.included[id]).length;
    if (!k) return { text: "Pick who is in", ok: false };
    return { text: `${k} ${k === 1 ? "person" : "people"} · ${rs(Math.round(total / k))} each`, ok: true };
  }
  if (form.mode === "shares") {
    const t = people.reduce((a, id) => a + (form.shares[id] ?? 0), 0);
    if (!t) return { text: "0 shares", ok: false };
    return { text: `${t} ${t === 1 ? "share" : "shares"} · ${rs(Math.round(total / t))} a share`, ok: true };
  }
  if (form.mode === "exact") {
    const given = people.reduce((a, id) => a + (parseMinor(form.exact[id] ?? "") ?? 0), 0);
    const d = total - given;
    if (d === 0) return { text: `✓ Adds up to ${rs(total)}`, ok: true };
    return d > 0 ? { text: `${rs(d)} left to give`, ok: false } : { text: `${rs(-d)} too much`, ok: false };
  }
  const t = people.reduce((a, id) => a + (parsePercentHundredths(form.percent[id] ?? "") ?? 0), 0);
  const pct = (h: number) => `${+(h / 100).toFixed(2)}%`;
  if (t === 10000) return { text: "✓ 100%", ok: true };
  return t < 10000 ? { text: `${pct(10000 - t)} left`, ok: false } : { text: `${pct(t - 10000)} too much`, ok: false };
}

/** A person's row: "You · paid", and "Your share ₹150" / "Owes ₹150" / "Not in this one". */
export function personLine(
  p: Pick<ExpensePreview["people"][number], "subjectId" | "owedMinor">,
  ctx: { meId: string | null; payerId: string | null; names: MemberNames | null; currency: string },
): { name: string; share: string } {
  const label = memberLabel(p.subjectId, ctx.meId, ctx.names);
  const name = p.subjectId === ctx.payerId ? `${label} · paid` : label;
  const owed = p.owedMinor ?? 0;
  const share = owed > 0 ? `${p.subjectId === ctx.meId ? "Your share" : "Owes"} ${shortMoney(owed, ctx.currency)}` : "Not in this one";
  return { name, share };
}

const SPLIT_WORD: Record<SplitMode, string> = { equal: "equally", exact: "by amount", percent: "by %", shares: "by shares" };

/** The one button: "Type the amount", "Save · ₹600 split equally", or what is still wrong. */
export function billSaveLabel(preview: Pick<ExpensePreview, "totalMinor" | "request" | "errors">, mode: SplitMode, status: BillStatus, currency: string): string {
  if (preview.totalMinor === null) return "Type the amount";
  if (preview.request) return `Save · ${shortMoney(preview.totalMinor, currency)} split ${SPLIT_WORD[mode]}`;
  if (!status.ok) return status.text;
  return preview.errors.title ?? preview.errors.payers ?? preview.errors.split ?? status.text;
}

/** The toast once it is saved: "₹600 split in Flat 4B". */
export function billToast(totalMinor: number, groupName: string, currency: string): string {
  return `${shortMoney(totalMinor, currency)} split in ${groupName}`;
}

/** The In row: "Flat 4B · 4 people". */
export function groupLine(name: string, people: number): string {
  return `${name} · ${people} ${people === 1 ? "person" : "people"}`;
}

/** Only digits and one dot, as the board's amount takes them. */
export const cleanBillAmount = (text: string) => text.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 9);
