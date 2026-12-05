/**
 * Member avatar colours by position (parity-inventory §1): you first (dark), then emerald, sky,
 * amber, purple, cycling; an unknown member is slate with "?".
 */
export const KS_AVATAR_TONES: readonly string[] = [
  "bg-[#0F172A] text-white ks-dark:bg-emerald-600",
  "bg-emerald-600 text-white",
  "bg-sky-600 text-white",
  "bg-amber-600 text-white",
  "bg-purple-600 text-white",
];

export const KS_AVATAR_UNKNOWN = "bg-slate-500 text-white";

export function avatarTone(index: number | null | undefined): string {
  if (index == null || !Number.isInteger(index) || index < 0) return KS_AVATAR_UNKNOWN;
  return KS_AVATAR_TONES[index % KS_AVATAR_TONES.length]!;
}

/** Up to two initials from a name ("Anu Mathew" → "AM", "Manu" → "M"); "?" without one. */
export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? [parts[0]![0]] : [parts[0]![0], parts[parts.length - 1]![0]];
  return letters.join("").toUpperCase();
}
