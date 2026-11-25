/**
 * cookpool-canvas CV-12: a group's page and its sheets, the Main board's
 * ("GROUP" morph, the kitchen sheet's gAdd / invite / gSettings / member /
 * confirm / newGroup / join), as pure view-models. The words are the
 * board's; the rules (who renames, removes, promotes, deletes) are TM-15 and
 * TM-19's, as the pre-canvas settings page had them.
 */

import type { WastePolicy } from "@saas/contracts/kitchen";
import { formatShort } from "@saas/spliteco-ui/money";
import type { FoodIconName } from "./food-icons";
import type { GroupRole } from "./groups";
import type { JoinFailure } from "./join-code";

/** The sheets the group page opens; `?sheet=` names one (the old settings page lands on `settings`). */
export type GroupSheet = "add" | "invite" | "settings" | "member" | "confirm";

export function groupSheetFrom(param: string | null | undefined): GroupSheet | null {
  return param === "invite" || param === "settings" || param === "add" ? param : null;
}

/** The group's page, optionally with a sheet open. */
export function groupPageHref(slug: string, sheet?: "invite" | "settings" | null): string {
  const base = `/groups/${encodeURIComponent(slug)}`;
  return sheet ? `${base}?sheet=${sheet}` : base;
}

/** The board's sheet titles. */
export function groupSheetTitle(sheet: GroupSheet, groupName: string, extra = ""): string {
  if (sheet === "add") return `Add to ${groupName}`;
  if (sheet === "invite") return "Invite people";
  if (sheet === "settings") return groupName;
  return extra;
}

/** "4 members" under the faces. */
export function membersWord(n: number): string {
  return `${n} ${n === 1 ? "member" : "members"}`;
}

/** The balance button: "You get back ₹1,500" / "You owe ₹220" / "All settled", and "Settle up ›". */
export function groupBalanceButton(minor: number, currency: string): { text: string; tone: "get" | "owe" | "plain"; cta: string } {
  const cta = "Settle up ›";
  if (minor > 0) return { text: `You get back ${formatShort(minor, currency)}`, tone: "get", cta };
  if (minor < 0) return { text: `You owe ${formatShort(-minor, currency)}`, tone: "owe", cta };
  return { text: "All settled", tone: "plain", cta };
}

/** Where the balance button goes: Money with this group grown open and its Settle up. */
export function groupSettleLink(orgId: string): string {
  return `/money?group=${encodeURIComponent(orgId)}&settle=1`;
}

/** A Money tab row from your view: "owes you" / "you owe" / "square". */
export function moneyRowWords(minor: number, currency: string): { sub: string; amount: string; tone: "get" | "owe" | "plain" } {
  if (minor > 0) return { sub: "owes you", amount: formatShort(minor, currency), tone: "get" };
  if (minor < 0) return { sub: "you owe", amount: formatShort(-minor, currency), tone: "owe" };
  return { sub: "square", amount: "", tone: "plain" };
}

/** + Add's three rows, each for this group. */
export function groupAddRows(group: { slug: string; id: string }): { id: string; label: string; sub: string; icon: FoodIconName; href: string }[] {
  return [
    { id: "expense", label: "Expense", sub: "A bill someone paid", icon: "receipt", href: `/groups/${encodeURIComponent(group.slug)}/expense` },
    { id: "item", label: "Pantry item", sub: "Something you bought for the kitchen", icon: "basket", href: `/pantry/new?pantry=${encodeURIComponent(group.id)}` },
    { id: "cook", label: "Dish I cooked", sub: "Post it so people can have some", icon: "pot", href: "/cook" },
  ];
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

/** Leave: the board's line with your balance there. */
export function leaveConfirm(groupName: string, minor: number | null, currency: string): Confirm {
  const bal = minor === null ? "" : ` Your balance here: ${minor >= 0 ? "you get back" : "you owe"} ${formatShort(Math.abs(minor), currency)}.`;
  return { title: `Leave ${groupName}?`, body: `To come back you’ll need its join link.${bal}`, yes: "Leave group", danger: true };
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

/** The Simplify debts row's line. */
export function simplifyLine(on: boolean): string {
  return on ? "Fewest payments: we combine who owes whom" : "Pay back exactly who you owe";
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

/** What Money opens on (CV-12): `?group=` grown open (with `settle=1`, its Settle up), `?list=groups`, `?sheet=new|join`. */
export function moneyOpenFrom(params: { get(name: string): string | null } | null | undefined): {
  list: "people" | "groups";
  group: { id: string; settle: boolean } | null;
  sheet: "new" | "join" | null;
} {
  const id = params?.get("group") ?? null;
  const group = id && /^org_[A-Za-z0-9_-]+$/.test(id) ? { id, settle: params?.get("settle") === "1" } : null;
  const sheetParam = params?.get("sheet");
  const sheet = sheetParam === "new" || sheetParam === "join" ? sheetParam : null;
  return { list: group || sheet || params?.get("list") === "groups" ? "groups" : "people", group, sheet };
}
