import { DISPLAY_NAME_MAX } from "@/components/account/profile";

/**
 * A display name, cleaned (sign-in.ts's, alone, cookpool-native NV-17): how
 * every screen shows a person (you.ts) needs only this, and importing it from
 * sign-in.ts put the sign-in flow's words and rules on every tab.
 */
export const NAME_MAX = DISPLAY_NAME_MAX;

export function cleanDisplayName(raw: string | null | undefined): string {
  return [...(raw ?? "").replace(/\s+/g, " ").trim()].slice(0, NAME_MAX).join("").trim();
}
