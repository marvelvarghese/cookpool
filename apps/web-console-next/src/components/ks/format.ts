/**
 * Money as the Shared Kitchen prototype shows it (KS-2, parity-inventory §1): rupees in the
 * en-IN grouping (₹1,23,456), whole rupees by default or exactly two decimals with `dec`.
 * Anything that is not a finite number shows as ₹0.
 */
export function formatINR(amount: number | string | null | undefined, dec = false): string {
  const raw = Number(amount);
  const n = Number.isFinite(raw) ? raw : 0;
  const digits = dec ? 2 : 0;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
