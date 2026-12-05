/**
 * The Profile page (cookpool-shared-kitchen KS-15): `/you`, reached from the avatar's Settings & Profile
 * sheet. Everything the old You (cookpool-canvas CV-13) had, in the Shared Kitchen look. Pure, so it is
 * unit-testable; `profile-ui.tsx` draws it.
 */

export type KsProfileRowId =
  | "edit"
  | "name"
  | "cooks"
  | "groups"
  | "community"
  | "explore"
  | "notifications"
  | "install"
  | "appearance"
  | "ai"
  | "assistants"
  | "blocked"
  | "help"
  | "privacy"
  | "spliteco"
  | "signout";

export interface KsProfileRow {
  id: KsProfileRowId;
  label: string;
  /** In-app path; null for rows that act here (Install, Appearance, Open SplitEco, Sign out). */
  href: string | null;
}

export interface KsProfileSection {
  title: string;
  rows: readonly KsProfileRow[];
}

export const KS_PROFILE_PATH = "/you";

/** The old You pages, each now its own KS screen. */
export const KS_YOU_PAGES = {
  edit: "/you/profile",
  name: "/you/settings",
  cooks: "/you/cooks",
  notifications: "/you/notifications",
  ai: "/you/ai",
  assistants: "/you/assistants",
  blocked: "/you/blocked",
} as const;

export const KS_HELP_HREF = "/login/help?next=%2Fyou";
export const KS_PRIVACY_HREF = "/login/help?next=%2Fyou#privacy";

/** The Profile page's menu, top to bottom; AI only while the cooking AI is on. */
export function ksProfileSections(opts: { aiOn: boolean }): KsProfileSection[] {
  const ai: KsProfileRow[] = opts.aiOn ? [{ id: "ai", label: "Cookpool AI", href: KS_YOU_PAGES.ai }] : [];
  return [
    {
      title: "Profile",
      rows: [
        { id: "edit", label: "Public profile", href: KS_YOU_PAGES.edit },
        { id: "name", label: "Name your groups see", href: KS_YOU_PAGES.name },
      ],
    },
    {
      title: "Kitchen",
      rows: [
        { id: "cooks", label: "My recipes & cooks", href: KS_YOU_PAGES.cooks },
        { id: "groups", label: "Kitchen groups & members", href: "/groups" },
        { id: "community", label: "Community", href: "/community" },
        { id: "explore", label: "Explore", href: "/explore" },
      ],
    },
    {
      title: "App",
      rows: [
        { id: "notifications", label: "Notifications", href: KS_YOU_PAGES.notifications },
        { id: "install", label: "Install the app", href: null },
        { id: "appearance", label: "Appearance", href: null },
      ],
    },
    { title: "AI & assistants", rows: [...ai, { id: "assistants", label: "Assistants", href: KS_YOU_PAGES.assistants }] },
    {
      title: "Privacy",
      rows: [
        { id: "blocked", label: "Blocked people", href: KS_YOU_PAGES.blocked },
        { id: "help", label: "Help centre", href: KS_HELP_HREF },
        { id: "privacy", label: "Privacy and terms", href: KS_PRIVACY_HREF },
      ],
    },
    {
      title: "Money",
      rows: [{ id: "spliteco", label: "Open SplitEco", href: null }],
    },
  ];
}

/** The three stats under the name: dishes cooked · recipes · groups ("–" while unread). */
export function ksProfileStats(s: { cooked: number | null; recipes: number | null; groups: number | null }): { value: string; label: string }[] {
  const v = (n: number | null) => (n === null ? "–" : String(n));
  return [
    { value: v(s.cooked), label: "dishes cooked" },
    { value: v(s.recipes), label: "recipes" },
    { value: v(s.groups), label: "groups" },
  ];
}

/** The line under the name: the @handle, else the email. */
export function ksProfileSubline(handle: string | null | undefined, email: string | null | undefined): string {
  return handle ? `@${handle}` : email ?? "";
}
