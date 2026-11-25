/**
 * The dish page (cookpool-canvas CV-7, the Main board's cook morph): the
 * pure parts. The page itself is `canvas-cook-ui.tsx`; the draft and what
 * Finish posts stay `cook-session.ts`'s.
 */
import { SERVING_STEP_MILLI, SERVING_WORDS, type ServingWord } from "@saas/contracts/kitchen";
import { servingText, type Serving } from "./dish";
import { shortMoney } from "./from-before";
import { startingServingsHalf } from "./cooked";
import { JUST_ME } from "./dish-maker";
import { MAX_EATEN_HALF, eatenHalf, finishSaveSwitch, startingEaters, type CookSession, type SessionDish } from "./cook-session";

/** The board's Served by, in its order: portion · bowl · plate · piece · g. */
export const SERVED_BY: readonly ServingWord[] = SERVING_WORDS;

/** A serving word as its step (TM-10: ½ a portion, bowl or plate; 1 piece; 50 g). */
export function servingFor(word: ServingWord): Serving {
  return { word, perHalfMilli: SERVING_STEP_MILLI[word] };
}

/** The dish page's choices: the cook's, else the defaults (the recipe's servings, split now, you at one, the save switch's own start). */
export function sessionDish(s: CookSession, meId: string): SessionDish {
  if (s.dish) return s.dish;
  return {
    servingWord: "portion",
    portionsHalf: startingServingsHalf(s),
    mode: "now",
    halves: startingEaters(meId),
    save: finishSaveSwitch(s)?.on ?? false,
  };
}

/** One of the dish page's choices changed, written back with the rest. */
export function withDish(s: CookSession, meId: string, change: Partial<SessionDish>): CookSession {
  return { ...s, dish: { ...sessionDish(s, meId), ...change } };
}

/** Makes −/+: a step less or more, never below one, never past MAX_EATEN_HALF. */
export function stepMakes(half: number, delta: 1 | -1): number {
  return Math.max(1, Math.min(MAX_EATEN_HALF, half + delta));
}

/** Served by: picking grams starts at 800 g (the board's), leaving grams starts at 4. */
export function pickServing(d: SessionDish, word: ServingWord): Partial<SessionDish> {
  if (word === d.servingWord) return {};
  if (word === "g") return { servingWord: word, portionsHalf: 16 };
  if (d.servingWord === "g") return { servingWord: word, portionsHalf: 8 };
  return { servingWord: word };
}

/** Each: one serving's share ("₹39"), per 100 g for grams ("₹12/100g"). */
export function eachText(totalMinor: number, currency: string, d: Pick<SessionDish, "servingWord" | "portionsHalf">): string {
  const half = Math.max(1, d.portionsHalf);
  if (d.servingWord === "g") return `${shortMoney(Math.round((totalMinor * 100_000) / (half * SERVING_STEP_MILLI.g)), currency)}/100g`;
  return shortMoney(Math.round((totalMinor * 1000) / (half * SERVING_STEP_MILLI[d.servingWord])), currency);
}

/** The sticky button: "Cook & post to Flat 4B · ₹156", or "Cook · ₹156" just for you. */
export function cookPostLabel(postTo: string, groupName: string | null, totalMinor: number, currency: string): string {
  const cost = shortMoney(totalMinor, currency);
  return postTo === JUST_ME ? `Cook · ${cost}` : `Cook & post to ${groupName ?? "the group"} · ${cost}`;
}

/** Who ate how much: "3 people · 3 portions of 4 portions" (the board's), and over when more is given out than it makes. */
export function whoAteText(d: SessionDish): { text: string; over: boolean } {
  const serving = servingFor(d.servingWord);
  const people = Object.values(d.halves).filter((h) => h > 0).length;
  const sum = eatenHalf(d.halves);
  return { text: `${people} ${people === 1 ? "person" : "people"} · ${servingText(sum, serving)} of ${servingText(d.portionsHalf, serving)}`, over: sum > d.portionsHalf };
}

/** Who ate's Done: "Done · shared out of 4 portions". */
export function whoAteDone(d: SessionDish): string {
  return `Done · shared out of ${servingText(d.portionsHalf, servingFor(d.servingWord))}`;
}

/** How to split, as the board words it. */
export const SPLIT_CHOICES: readonly { value: SessionDish["mode"]; label: string; caption: string }[] = [
  { value: "now", label: "Split now", caption: "You set who ate how much" },
  { value: "claim", label: "Let them claim", caption: "Post it · people take their portion" },
];

/** Everyone at one serving step × 2 (the board's Everyone), or only you. */
export function everyone(roster: readonly string[], meId: string): Record<string, number> {
  return Object.fromEntries([meId, ...roster.filter((id) => id !== meId)].map((id) => [id, 2]));
}
