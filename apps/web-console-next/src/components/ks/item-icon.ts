/**
 * The pantry item glyph and tint (prototype `getItemIcon`, parity-inventory §1): the first rule
 * whose word is in the lowercased name wins; then the Produce category; else a package.
 * Dependency-free so the rules are unit-testable; `KsItemIcon` renders it with Lucide.
 */
export type KsItemIconName =
  | "milk"
  | "egg"
  | "droplet"
  | "coffee"
  | "fish"
  | "drumstick"
  | "wheat"
  | "croissant"
  | "sandwich"
  | "leaf"
  | "package";

export interface KsItemIconSpec {
  icon: KsItemIconName;
  /** Tailwind classes for the tile's background and the glyph's colour, light and `ks-dark:`. */
  tone: string;
}

const RULES: readonly { words: readonly string[]; icon: KsItemIconName; tone: string }[] = [
  { words: ["milk"], icon: "milk", tone: "bg-sky-50 ks-dark:bg-sky-500/15 text-sky-600 ks-dark:text-sky-400" },
  { words: ["egg"], icon: "egg", tone: "bg-amber-50 ks-dark:bg-amber-500/15 text-amber-600 ks-dark:text-amber-400" },
  { words: ["oil", "honey", "soy"], icon: "droplet", tone: "bg-yellow-50 ks-dark:bg-yellow-500/15 text-yellow-600 ks-dark:text-yellow-400" },
  { words: ["coffee", "espresso"], icon: "coffee", tone: "bg-stone-100 ks-dark:bg-stone-500/20 text-stone-700 ks-dark:text-stone-300" },
  { words: ["salmon", "fish"], icon: "fish", tone: "bg-rose-50 ks-dark:bg-rose-500/15 text-rose-600 ks-dark:text-rose-400" },
  { words: ["chicken", "meat"], icon: "drumstick", tone: "bg-orange-50 ks-dark:bg-orange-500/15 text-orange-600 ks-dark:text-orange-400" },
  { words: ["rice", "quinoa", "oat", "pasta"], icon: "wheat", tone: "bg-amber-50 ks-dark:bg-amber-500/15 text-amber-700 ks-dark:text-amber-400" },
  { words: ["bread"], icon: "croissant", tone: "bg-orange-50 ks-dark:bg-orange-500/15 text-orange-600 ks-dark:text-orange-400" },
  { words: ["cheese", "paneer", "butter", "yogurt"], icon: "sandwich", tone: "bg-indigo-50 ks-dark:bg-indigo-500/15 text-indigo-600 ks-dark:text-indigo-400" },
];

const PRODUCE: KsItemIconSpec = { icon: "leaf", tone: "bg-emerald-50 ks-dark:bg-emerald-500/15 text-emerald-600 ks-dark:text-emerald-400" };
const FALLBACK: KsItemIconSpec = { icon: "package", tone: "bg-slate-100 ks-dark:bg-white/10 text-slate-600 ks-dark:text-slate-300" };

export function getItemIcon(name: string | null | undefined, category?: string | null): KsItemIconSpec {
  const n = (name ?? "").toLowerCase();
  for (const rule of RULES) {
    if (rule.words.some((w) => n.includes(w))) return { icon: rule.icon, tone: rule.tone };
  }
  return category === "Produce" ? PRODUCE : FALLBACK;
}
