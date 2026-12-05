import type { Look } from "@/lib/look";

/**
 * Settings & Profile (cookpool-shared-kitchen KS-10; prototype `openSettingsModal`,
 * parity-inventory.md §3.9): the rows that reach what the removed Home, Groups and You tabs did.
 */

export type KsSettingsRowId =
  | "notifications"
  | "groups"
  | "cooks"
  | "community"
  | "explore"
  | "install"
  | "assistants"
  | "blocked"
  | "account"
  | "spliteco"
  | "signout";

export interface KsSettingsLink {
  id: KsSettingsRowId;
  label: string;
  hint: string;
  /** In-app path; null for rows that act (Install, Open SplitEco, Sign out). */
  href: string | null;
}

/** The sheet's profile card opens the Profile page (KS-15). */
export const KS_PROFILE_HREF = "/you";

export const KS_SETTINGS_ROWS: readonly KsSettingsLink[] = [
  { id: "notifications", label: "Notifications", hint: "Inbox and alerts on this phone", href: "/you/notifications" },
  { id: "groups", label: "Kitchen groups & members", hint: "Invite, members, group settings", href: "/groups" },
  { id: "cooks", label: "My recipes & cooks", hint: "What you cook and save", href: "/you/cooks" },
  { id: "community", label: "Community", hint: "Cooks you follow", href: "/community" },
  { id: "explore", label: "Explore", hint: "Find recipes and cooks", href: "/explore" },
  { id: "install", label: "Install app", hint: "Add Cookpool to your home screen", href: null },
  { id: "assistants", label: "Assistants", hint: "Connected AI assistants", href: "/you/assistants" },
  { id: "blocked", label: "Blocked", hint: "People you blocked", href: "/you/blocked" },
  { id: "account", label: "Profile & all settings", hint: "Edit profile, AI, privacy and more", href: "/you" },
  { id: "spliteco", label: "Open SplitEco", hint: "Balances and settle up", href: null },
  { id: "signout", label: "Sign out", hint: "You can sign back in with SplitEco.", href: null },
];

/** The two-way chooser shows what is on screen: a System look resolves to the phone's scheme. */
export function shownLook(look: Look, phoneDark: boolean): "light" | "dark" {
  return look === "system" ? (phoneDark ? "dark" : "light") : look;
}

export function appearanceSubtitle(shown: "light" | "dark"): string {
  return shown === "dark" ? "Dark theme" : "Fresh light theme";
}

export function appearanceToast(next: "light" | "dark"): string {
  return next === "dark" ? "Dark mode enabled" : "Light mode enabled";
}
