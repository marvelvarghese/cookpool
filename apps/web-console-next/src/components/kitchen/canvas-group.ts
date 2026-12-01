/**
 * cookpool-canvas CV-12: a group's page and its sheets, the Main board's
 * ("GROUP" morph, the kitchen sheet's gAdd / invite / gSettings / member /
 * confirm / newGroup / join), as pure view-models. The words are the
 * board's; the rules (who renames, removes, promotes, deletes) are TM-15 and
 * TM-19's, as the pre-canvas settings page had them.
 */

import type { WastePolicy } from "@saas/contracts/kitchen";
import type { GroupRole } from "./groups";
import type { JoinFailure } from "./join-code";

/** The settings drawer's sheets (GroupSettingsDrawer); it opens on `settings` or `invite`. */
export type GroupSheet = "invite" | "settings" | "member" | "confirm";

/** The group's page, optionally with a sheet open. */
export function groupPageHref(slug: string, sheet?: "invite" | "settings" | null): string {
  const base = `/groups/${encodeURIComponent(slug)}`;
  return sheet ? `${base}?sheet=${sheet}` : base;
}

/** The board's sheet titles. */
export function groupSheetTitle(sheet: GroupSheet, groupName: string, extra = ""): string {
  if (sheet === "invite") return "Invite people";
  if (sheet === "settings") return groupName;
  return extra;
}

/** "4 members" (the join screen's line). */
export function membersWord(n: number): string {
  return `${n} ${n === 1 ? "member" : "members"}`;
}

/** The role under a member's name: "Owner", "Admin", "Can only view", nothing for a member. */
export function memberRoleWord(role: GroupRole | null): string {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Admin";
  if (role === "viewer") return "Can only view";
  return "";
}

export type MemberAction = "owner" | "admin" | "remove";

/**
 * What you can do to someone (TM-15): an owner makes anyone else an owner or
 * an admin and removes them; an admin removes anyone but an owner. Never yourself.
 */
export function memberActions(myRole: GroupRole | null, theirRole: GroupRole | null, you: boolean): { id: MemberAction; label: string; sub: string }[] {
  if (you) return [];
  const out: { id: MemberAction; label: string; sub: string }[] = [];
  if (myRole === "owner" && theirRole !== "owner") {
    out.push({ id: "owner", label: "Make owner", sub: "They can do everything you can. You stay an owner." });
    if (theirRole !== "admin") out.push({ id: "admin", label: "Make admin", sub: "They can change the link and the rules." });
  }
  if (myRole === "owner" || (myRole === "admin" && theirRole !== "owner")) {
    out.push({ id: "remove", label: "Remove from group", sub: "They keep their balance and can be added back with the link." });
  }
  return out;
}

export interface Confirm {
  title: string;
  body: string;
  /** Null: the sheet only says it (OK). */
  yes: string | null;
  danger: boolean;
}

export function confirmFor(action: MemberAction, name: string, groupName: string): Confirm {
  if (action === "owner") return { title: `Make ${name} an owner?`, body: "They can do everything you can. You stay an owner.", yes: "Make owner", danger: false };
  if (action === "admin") return { title: `Make ${name} an admin?`, body: "They can change the link and the rules, but not owners.", yes: "Make admin", danger: false };
  return { title: `Remove ${name} from ${groupName}?`, body: "Their balance here stays, so it can still be settled. They can come back with the join link.", yes: "Remove", danger: true };
}

export const NEW_LINK_CONFIRM: Confirm = { title: "Make a new join link?", body: "The old link stops working.", yes: "Make new link", danger: false };
export const LAST_OWNER_CONFIRM: Confirm = { title: "You’re the last owner", body: "Make someone else an owner first.", yes: null, danger: false };

/** Leave: the board's line. */
export function leaveConfirm(groupName: string): Confirm {
  return { title: `Leave ${groupName}?`, body: "To come back you’ll need its join link.", yes: "Leave group", danger: true };
}

export function deleteConfirm(groupName: string): Confirm {
  return {
    title: `Delete ${groupName}?`,
    body: "It goes for everyone: its pantry, dishes and bills. Balances that are not settled are kept on each person’s page. This can’t be undone.",
    yes: "Delete group",
    danger: true,
  };
}

/** Delete group (TM-19): an owner's, and only once everyone is settled. */
export function deleteState(role: GroupRole | null, settled: boolean | null): { shown: boolean; enabled: boolean; note: string | null } {
  if (role !== "owner") return { shown: false, enabled: false, note: null };
  if (settled) return { shown: true, enabled: true, note: null };
  return { shown: true, enabled: false, note: settled === null ? null : "Everyone settles up first" };
}

/** The Food that goes off choices, in the board's words. */
export const WASTE_CHOICES: readonly { value: WastePolicy; label: string; sub: string }[] = [
  { value: "split_equally", label: "Shared by everyone", sub: "Split among the group, like a staple" },
  { value: "buyer_absorbs", label: "On whoever bought it", sub: "The person who paid takes the loss" },
];

/** The currencies the New group sheet offers as chips (the board's three). */
export const NEW_GROUP_CURRENCIES = ["INR", "USD", "EUR"] as const;

export function currencyNote(locked: boolean): string {
  return locked ? "The currency is already set" : "Pick before the first bill";
}

/** The join link as the invite card writes it: no scheme. */
export function linkText(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

/** The Join sheet's found card line. */
export function joinSub(memberCount: number): string {
  return membersWord(memberCount);
}

/** The Join sheet's red card. */
export function joinError(kind: JoinFailure | "bad"): { title: string; body: string } {
  if (kind === "full") return { title: "This group is full", body: "Ask someone in it to make room." };
  if (kind === "too_many_groups") return { title: "You’re in as many groups as you can be", body: "Leave one you no longer use to join another." };
  if (kind === "error") return { title: "Couldn’t check this link", body: "Try again in a moment." };
  return { title: "This link doesn’t work", body: "Check the code, or ask for a new link." };
}
