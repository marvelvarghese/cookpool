"use client";

import * as React from "react";
import Link from "./link";
import { useQueryClient } from "@tanstack/react-query";
import type { PublicOrganization, JoinPreview } from "@saas/contracts/membership";
import type { KitchenMember, WastePolicy } from "@saas/contracts/kitchen";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, useApiQuery } from "@/lib/query";
import { forgetRecentGroup, recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { CV_CARD_FOOT, CV_SCREEN_TITLE, CanvasFace, CanvasPanel, CanvasToggle } from "../canvas/kit";
import { useProfile } from "./data";
import { useBack } from "./back-ui";
import { useKitchenRouter } from "./transition-ui";
import { refreshLedger, useBalances, useGroupRole } from "./ledger-data";
import { memberLabel, type MemberNames } from "./members";
import { useMemberNames } from "./people-data";
import { roleFromKitchen, type GroupRole } from "./groups";
import { extractJoinCode, formatJoinCode, joinFailureKind, joinUrl, type JoinFailure } from "./join-code";
import { EMPTY_ADD_GROUP, createGroup, type AddGroupForm } from "./money-add-group";
import { MONEY_ADD_GROUP_HREF } from "./money-native";
import {
  LAST_OWNER_CONFIRM,
  NEW_GROUP_CURRENCIES,
  NEW_LINK_CONFIRM,
  WASTE_CHOICES,
  confirmFor,
  currencyNote,
  deleteConfirm,
  deleteState,
  groupPageHref,
  groupSheetTitle,
  joinError,
  joinSub,
  leaveConfirm,
  linkText,
  memberActions,
  memberRoleWord,
  simplifyLine,
  type Confirm,
  type GroupSheet,
  type MemberAction } from "./canvas-group";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
const SHEET_ROW = "cv-press flex w-full items-center gap-3 rounded-[18px] bg-card text-left";
const INPUT = "min-w-0 flex-1 border-0 bg-transparent text-[17px] font-extrabold text-foreground outline-none placeholder:text-muted-foreground";
const CAPS = "text-[12px] font-extrabold text-muted-foreground";

/**
 * A group's settings, as one drawer (the owner, 2026-11-26: the separate
 * group page "is not part of our UI"; everything lives in Money's group
 * layer, behind its gear). It is the old page's sheets, nothing else:
 * Settings (name, members, rules with Simplify debts, Leave, Delete),
 * Invite people, a member's actions and the confirm. `open` says which
 * sheet it starts on; the rest is navigated inside it.
 */
export function GroupSettingsDrawer({ group, open, onClose, onLeft, onSettle }: {
  group: PublicOrganization;
  open: "settings" | "invite" | null;
  onClose: () => void;
  /** You left or deleted the group: the drawer is closed; close what shows the group too. */
  onLeft: () => void;
  /** "Settle up first" (Leave with money open): open Settle up for this group. */
  onSettle: () => void;
}) {
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const { members, role, manager } = useGroupRole(group.id, myId);
  const names = useMemberNames(members.data);
  const balances = useBalances(group.id);
  const [sheet, setSheet] = React.useState<GroupSheet | null>(open);
  const [memberSel, setMemberSel] = React.useState<KitchenMember | null>(null);
  const [confirm, setConfirm] = React.useState<{ c: Confirm; run: (() => Promise<void> | void) | null } | null>(null);
  React.useEffect(() => setSheet(open), [open]);

  const ask = (c: Confirm, run: (() => Promise<void> | void) | null) => {
    setConfirm({ c, run });
    setSheet("confirm");
  };
  const close = () => {
    setSheet(null);
    onClose();
  };
  const myMinor = myId && balances.data ? balances.data.balances.find((b) => b.subjectId === myId)?.balanceMinor ?? 0 : null;

  return (
    <CanvasPanel open={sheet !== null} onClose={close} height="86%" title={sheet ? groupSheetTitle(sheet, group.name, sheet === "member" && memberSel ? memberLabel(memberSel.subjectId, myId, names) : confirm?.c.title ?? "") : ""}>
      {sheet === "invite" ? (
        <InviteSheet group={group} manager={manager} ask={ask} onDone={() => setSheet("invite")} />
      ) : sheet === "settings" ? (
        <SettingsSheet
          group={group}
          myId={myId}
          role={role}
          manager={manager}
          members={members.data}
          membersError={!!members.error}
          reloadMembers={members.reload}
          names={names}
          myMinor={myMinor}
          currency={balances.data?.currency ?? "INR"}
          settled={balances.data ? balances.data.balances.every((b) => b.balanceMinor === 0) : null}
          onInvite={() => setSheet("invite")}
          onMember={(m) => {
            setMemberSel(m);
            setSheet("member");
          }}
          ask={ask}
          onSettle={() => {
            close();
            onSettle();
          }}
          onLeft={() => {
            setSheet(null);
            onLeft();
          }}
        />
      ) : sheet === "member" && memberSel ? (
        <MemberSheet group={group} member={memberSel} myRole={role} myId={myId} names={names} ask={ask} onDone={() => setSheet("settings")} />
      ) : sheet === "confirm" && confirm ? (
        <div className="flex flex-col gap-3">
          <p className="text-[15px] font-semibold leading-normal text-muted-foreground">{confirm.c.body}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSheet("settings")} className={cx("cv-press h-[52px] rounded-[18px] bg-card text-[15px] font-extrabold", !confirm.c.yes && "col-span-2")}>{confirm.c.yes ? "Cancel" : "OK"}</button>
            {confirm.c.yes ? (
              <ConfirmYes label={confirm.c.yes} danger={confirm.c.danger} run={confirm.run} />
            ) : null}
          </div>
        </div>
      ) : null}
    </CanvasPanel>
  );
}

function ConfirmYes({ label, danger, run }: { label: string; danger: boolean; run: (() => Promise<void> | void) | null }) {
  const [busy, setBusy] = React.useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!run || busy) return;
        setBusy(true);
        try {
          await run();
        } finally {
          setBusy(false);
        }
      }}
      className={cx("cv-press h-[52px] w-full rounded-[18px] text-[15px] font-extrabold text-primary-foreground disabled:opacity-60", danger ? "bg-[hsl(var(--cp-owe))]" : "bg-primary")}
    >
      {label}
    </button>
  );
}

// ── Invite ─────────────────────────────────────────────────────────

/** Invite people: the join code big, its link, Copy link and Share; owners and admins make a new link. */
function InviteSheet({ group, manager, ask, onDone }: { group: PublicOrganization; manager: boolean; ask: (c: Confirm, run: () => Promise<void>) => void; onDone: () => void }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const code = useApiQuery(qk.joinCode(group.id), () => wrap(async () => (await client.memberships.getJoinCode(group.id)).code));
  const link = code.data && typeof window !== "undefined" ? joinUrl(window.location.origin, code.data) : "";
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast({ kind: "success", title: "Link copied" });
    } catch {
      toast({ kind: "error", title: "Couldn't copy the link" });
    }
  };
  // The phone's own share sheet where there is one; elsewhere Share copies.
  const share = () => {
    if (!link) return;
    if (typeof navigator.share === "function") void navigator.share({ title: group.name, url: link }).catch(() => undefined);
    else void copy();
  };
  const rotate = async () => {
    const r = await wrap(() => client.memberships.rotateJoinCode(group.id, { idempotencyKey: crypto.randomUUID() }));
    if (!r.ok) {
      toast({ kind: "error", title: "Couldn't change the link", description: r.error.message });
      return;
    }
    qc.setQueryData(qk.joinCode(group.id), r.data.code);
    toast({ kind: "success", title: "New join link ready" });
    onDone();
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-[24px] bg-card p-[22px] text-center">
        <div className="text-[13px] font-bold text-muted-foreground">Join code for {group.name}</div>
        {code.error ? (
          <div className="mt-2 text-[15px] font-bold">{manager ? "Couldn’t load the link." : "Ask an owner or admin for the join link."}</div>
        ) : (
          <>
            <div key={code.data ?? ""} className="cv-bump mt-2 font-mono text-[34px] font-extrabold tracking-[.08em]">{code.data ? formatJoinCode(code.data) : "…"}</div>
            <div className="mt-1.5 break-all text-[12px] font-semibold text-muted-foreground">{link ? linkText(link) : ""}</div>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!link} onClick={() => void copy()} className="cv-press h-[52px] rounded-[18px] bg-card text-[15px] font-extrabold disabled:opacity-50">Copy link</button>
        <button type="button" disabled={!link} onClick={share} className="cv-press h-[52px] rounded-[18px] bg-primary text-[15px] font-extrabold text-primary-foreground disabled:opacity-50">Share</button>
      </div>
      {manager ? (
        <button type="button" onClick={() => ask(NEW_LINK_CONFIRM, rotate)} className="cv-press h-11 text-[14px] font-extrabold text-muted-foreground">Make a new link</button>
      ) : null}
    </div>
  );
}

// ── Settings ───────────────────────────────────────────────────────

function SettingsSheet(p: {
  group: PublicOrganization;
  myId: string | null;
  role: GroupRole | null;
  manager: boolean;
  members: KitchenMember[] | null;
  membersError: boolean;
  reloadMembers: () => void;
  names: MemberNames;
  myMinor: number | null;
  currency: string;
  settled: boolean | null;
  onInvite: () => void;
  onMember: (m: KitchenMember) => void;
  ask: (c: Confirm, run: (() => Promise<void>) | null) => void;
  onSettle: () => void;
  onLeft: () => void;
}) {
  const { group, myId, role, manager, names } = p;
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [draft, setDraft] = React.useState(group.name);
  React.useEffect(() => setDraft(group.name), [group.name]);
  const next = draft.trim().replace(/\s+/g, " ");
  const dirty = manager && next !== "" && next !== group.name && next.length <= 60;

  const rename = async () => {
    if (!dirty) return;
    const r = await wrap(() => client.memberships.rename(group.id, next));
    if (!r.ok) {
      toast({ kind: "error", title: "Couldn't rename the group", description: r.error.message });
      return;
    }
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    toast({ kind: "success", title: `Renamed to ${r.data.organization.name}` });
  };

  const sorted = React.useMemo(() => (p.members ? [...p.members].sort((a, b) => (a.subjectId === myId ? -1 : b.subjectId === myId ? 1 : 0)) : []), [p.members, myId]);
  const del = deleteState(role, p.settled);

  const leave = async () => {
    const r = await wrap(() => client.memberships.leave(group.id, { idempotencyKey: crypto.randomUUID() }));
    if (!r.ok) {
      if (r.error.reason === "last_owner") {
        p.ask(LAST_OWNER_CONFIRM, null);
        return;
      }
      if (r.error.reason === "balance_not_settled") {
        refreshLedger(qc, group.id);
        p.ask({ title: "Settle up first", body: "You can leave once nobody owes anybody between you and the group.", yes: "Settle up", danger: false }, async () => p.onSettle());
        return;
      }
      toast({ kind: "error", title: "Couldn't leave the group", description: r.error.message });
      return;
    }
    p.onLeft();
    toast({ kind: "success", title: `You left ${group.name}` });
    forgetRecentGroup(group.slug);
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => old?.filter((g) => g.id !== group.id));
    for (const key of [qk.members(group.id), qk.kitchenMembers(group.id), qk.joinCode(group.id), qk.kitchenSettings(group.id), qk.kitchenLedger(group.id)]) qc.removeQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: qk.kitchenMe() });
    void qc.invalidateQueries({ queryKey: ["money"] });
  };

  const remove = async () => {
    const r = await wrap(() => client.memberships.deleteGroup(group.id));
    if (!r.ok) {
      toast({ kind: "error", title: "Couldn't delete the group", description: r.error.message });
      return;
    }
    p.onLeft();
    forgetRecentGroup(group.slug);
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: ["money"] });
    toast({ kind: "success", title: `${group.name} deleted` });
  };

  const lastOwner = role === "owner" && (p.members ?? []).filter((m) => roleFromKitchen(m.role) === "owner").length === 1;

  return (
    <div className="flex flex-col gap-3.5">
      <label className="flex items-center gap-2 rounded-[18px] bg-card py-2 pl-4 pr-2">
        <span className="flex flex-1 flex-col">
          <span className={CAPS}>GROUP NAME</span>
          <input value={draft} readOnly={!manager} maxLength={60} aria-label="Group name" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void rename(); }} className={cx(INPUT, "py-0.5")} />
        </span>
        {dirty ? <button type="button" onClick={() => void rename()} className="cv-press h-10 rounded-[13px] bg-primary px-3.5 text-[14px] font-extrabold text-primary-foreground">Rename</button> : null}
      </label>

      <div>
        <div className={cx(CAPS, "cv-num mb-2")}>MEMBERS · {p.members?.length ?? "…"}</div>
        <div className="rounded-[20px] bg-card px-3 py-1">
          {p.membersError ? (
            <button type="button" onClick={p.reloadMembers} className="flex h-[58px] w-full items-center text-sm text-muted-foreground">Couldn&apos;t load who&apos;s in. Try again</button>
          ) : (
            <ul className="flex flex-col [&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
              {sorted.map((m) => {
                const r = roleFromKitchen(m.role);
                const you = m.subjectId === myId;
                const label = memberLabel(m.subjectId, myId, names);
                const acts = m.memberId ? memberActions(role, r, you) : [];
                const who = (
                  <>
                    <CanvasFace name={label} size={38} me={you} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-extrabold">{label}</span><span className="block text-[12px] font-bold text-muted-foreground">{memberRoleWord(r)}</span></span>
                  </>
                );
                return (
                  <li key={m.subjectId} className="flex h-[58px] items-center gap-3">
                    {you ? <span className="flex min-w-0 flex-1 items-center gap-3">{who}</span> : <Link href={`/people/${encodeURIComponent(m.subjectId)}`} className="cv-press flex min-w-0 flex-1 items-center gap-3">{who}</Link>}
                    {acts.length ? (
                      <button type="button" onClick={() => p.onMember(m)} aria-label={`Change ${label}'s role`} className="cv-press h-10 w-10 shrink-0 rounded-[13px] bg-background text-[18px] font-extrabold">⋯</button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" onClick={p.onInvite} className={cx(CV_CARD_FOOT, "h-[50px]")}>+ Invite people</button>
        </div>
      </div>

      <div>
        <div className={cx(CAPS, "mb-2")}>RULES</div>
        <RulesCard group={group} manager={manager} />
      </div>

      <button
        type="button"
        onClick={() => (lastOwner ? p.ask(LAST_OWNER_CONFIRM, null) : p.ask(leaveConfirm(group.name, p.myMinor, p.currency), leave))}
        className="cv-press h-[52px] rounded-[18px] bg-[hsl(var(--cp-owe-tint))] text-[15px] font-extrabold text-[hsl(var(--cp-owe))]"
      >
        Leave group
      </button>
      {del.shown ? (
        <div className="flex flex-col items-center">
          <button type="button" disabled={!del.enabled} onClick={() => p.ask(deleteConfirm(group.name), remove)} className="cv-press h-11 text-[14px] font-extrabold text-[hsl(var(--cp-owe))] disabled:opacity-50">Delete group</button>
          {del.note ? <span className="text-[12px] font-semibold text-muted-foreground">{del.note}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Rules: Food that goes off, Simplify debts and the currency. Owners and admins change them, each as it is tapped. */
function RulesCard({ group, manager }: { group: PublicOrganization; manager: boolean }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const settings = useApiQuery(qk.kitchenSettings(group.id), () => wrap(() => client.kitchen.getSettings(group.id)));
  const plan = useApiQuery(["spliteco-settle-plan", group.id] as const, () => wrap(() => client.spliteco.settlePlan(group.id)));
  const [simplify, setSimplify] = React.useState<boolean | null>(null);
  const simplifyOn = simplify ?? plan.data?.simplifyDebts ?? true;
  const only = "Only owners and admins can change the rules";

  const save = async (body: { wastePolicy?: WastePolicy; currency?: string }) => {
    if (!manager) {
      toast({ kind: "warning", title: only });
      return;
    }
    const r = await wrap(() => client.kitchen.updateSettings(group.id, body, { idempotencyKey: crypto.randomUUID() }));
    if (!r.ok) {
      if (r.error.reason === "currency_locked") {
        toast({ kind: "warning", title: "The currency is already set" });
        settings.reload();
        return;
      }
      toast({ kind: "error", title: "Couldn't save", description: r.error.message });
      return;
    }
    qc.setQueryData(qk.kitchenSettings(group.id), r.data);
  };
  const flip = async (on: boolean) => {
    if (!manager) {
      toast({ kind: "warning", title: "Only owners and admins can change this" });
      return;
    }
    setSimplify(on);
    const r = await wrap(() => client.spliteco.setGroupSettings(group.id, { simplifyDebts: on }));
    if (!r.ok) {
      setSimplify(!on);
      toast({ kind: "error", title: "Couldn't change it", description: r.error.message });
      return;
    }
    // The plan (who pays whom) is what Simplify changes; it is read here, outside ["money"].
    plan.reload();
    void qc.invalidateQueries({ queryKey: ["money"] });
  };

  const waste = settings.data?.wastePolicy ?? null;
  const locked = settings.data ? settings.data.updatedAt !== null : true;
  const cur = settings.data?.currency ?? "INR";
  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-card px-3.5 pb-3 pt-1.5">
      <div className="pt-2 text-[15px] font-extrabold">Food that goes off</div>
      {settings.error ? (
        <button type="button" onClick={settings.reload} className="py-2 text-left text-sm text-muted-foreground">Couldn&apos;t load the rules. Try again</button>
      ) : (
        <WasteRadio value={waste} onPick={(w) => void save({ wastePolicy: w })} />
      )}
      <div className="flex items-center gap-3 pb-2.5 pt-3 shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
        <span className="flex-1"><span className="block text-[15px] font-extrabold">Simplify debts</span><span className="block text-[12px] font-semibold text-muted-foreground">{simplifyLine(simplifyOn)}</span></span>
        <CanvasToggle label="Simplify debts" checked={simplifyOn} onChange={(on) => void flip(on)} />
      </div>
      <div className="flex items-center justify-between gap-3 pt-2.5 shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
        <span><span className="block text-[15px] font-extrabold">Currency</span><span className="block text-[12px] font-semibold text-muted-foreground">{currencyNote(locked)}</span></span>
        {locked || !manager ? (
          <span className="flex h-9 items-center gap-1.5 rounded-[12px] bg-background px-3.5 text-[14px] font-extrabold">
            {cur}
            {locked ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="text-muted-foreground"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg> : null}
          </span>
        ) : (
          <CurrencyChips value={cur} onPick={(c) => void save({ currency: c })} />
        )}
      </div>
    </div>
  );
}

function WasteRadio({ value, onPick }: { value: WastePolicy | null; onPick: (w: WastePolicy) => void }) {
  return (
    <div role="radiogroup" aria-label="Food that goes off" className="flex flex-col gap-2">
      {WASTE_CHOICES.map((w) => {
        const on = w.value === value;
        return (
          <button key={w.value} type="button" role="radio" aria-checked={on} onClick={() => onPick(w.value)} className={cx("cv-press flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left", on ? "bg-background" : "bg-card")}>
            <span className="flex-1"><span className="block text-[14px] font-extrabold">{w.label}</span><span className="block text-[12px] font-semibold text-muted-foreground">{w.sub}</span></span>
            <span aria-hidden="true" className={cx("flex h-[22px] w-[22px] items-center justify-center rounded-full shadow-[inset_0_0_0_2px]", on ? "shadow-[hsl(var(--primary))]" : "shadow-[hsl(var(--cp-line))]")}>
              <span className={cx("h-[11px] w-[11px] rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(.3,1.4,.5,1)]", on ? "scale-100" : "scale-0")} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function CurrencyChips({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <span role="radiogroup" aria-label="Currency" className="flex gap-1 rounded-[12px] bg-[hsl(var(--cp-line))] p-[3px]">
      {NEW_GROUP_CURRENCIES.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={c === value} onClick={() => onPick(c)} className={cx("h-[34px] rounded-[9px] px-3 text-[13px] font-extrabold", c === value ? "bg-card text-foreground" : "text-muted-foreground")}>{c}</button>
      ))}
    </span>
  );
}

// ── A member ───────────────────────────────────────────────────────

function MemberSheet({ group, member, myRole, myId, names, ask, onDone }: {
  group: PublicOrganization; member: KitchenMember; myRole: GroupRole | null; myId: string | null; names: MemberNames; ask: (c: Confirm, run: () => Promise<void>) => void; onDone: () => void;
}) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const name = memberLabel(member.subjectId, myId, names);
  const acts = memberActions(myRole, roleFromKitchen(member.role), member.subjectId === myId);
  const run = (a: MemberAction) => async () => {
    const id = member.memberId;
    if (!id) return;
    const r = a === "remove"
      ? await wrap(() => client.memberships.removeMember(group.id, id))
      : await wrap(() => client.memberships.updateMemberRole(group.id, id, { role: a }));
    for (const key of [qk.kitchenMembers(group.id), qk.members(group.id), qk.kitchenMe()]) void qc.invalidateQueries({ queryKey: key });
    if (!r.ok) {
      toast({ kind: "error", title: a === "remove" ? `Couldn't remove ${name}` : "Couldn't change the role", description: r.error.message });
      return;
    }
    toast({ kind: "success", title: a === "remove" ? `${name} removed` : `${name} is now ${a === "owner" ? "an owner" : "an admin"}` });
    onDone();
  };
  return (
    <div className="flex flex-col gap-2">
      {acts.map((a) => (
        <button key={a.id} type="button" onClick={() => ask(confirmFor(a.id, name, group.name), run(a.id))} className={cx(SHEET_ROW, "block p-3.5")}>
          <span className="block text-[15px] font-extrabold">{a.label}</span>
          <span className="block text-[12px] font-semibold text-muted-foreground">{a.sub}</span>
        </button>
      ))}
    </div>
  );
}

// ── New group and Join (Money's + New and Join) ─────────────────────

/** New group: the name, the currency chips, Food that goes off, and Create group; it lands on the group with Invite open. */
export function NewGroupPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const router = useKitchenRouter();
  const [form, setForm] = React.useState<AddGroupForm>(EMPTY_ADD_GROUP);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const ready = form.name.trim().length > 0 && !busy;

  const create = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const out = await createGroup(
      {
        createOrganization: (body) => wrap(() => client.organizations.create(body, { idempotencyKey: crypto.randomUUID() })),
        saveSettings: (orgId, body) => wrap(() => client.kitchen.updateSettings(orgId, body, { idempotencyKey: crypto.randomUUID() })),
      },
      form,
      Math.random().toString(36).slice(2, 6),
    );
    setBusy(false);
    if (!out.ok) {
      setError(out.message);
      return;
    }
    const { org } = out;
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => (old ? [...old, org] : [org]));
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: ["money"] });
    if (out.settings) qc.setQueryData(qk.kitchenSettings(org.id), out.settings);
    toast(out.settings ? { kind: "success", title: `${org.name} is ready · invite people` } : { kind: "warning", title: `${org.name} created, but its rules weren't saved`, description: out.settingsError ?? undefined });
    recordRecentGroup(org.slug);
    setForm(EMPTY_ADD_GROUP);
    onClose();
    router.push(groupPageHref(org.slug, "invite"));
  };

  return (
    <CanvasPanel open={open} onClose={onClose} title="New group">
      <div className="flex flex-col gap-3">
        <label className="flex h-[54px] items-center rounded-[18px] bg-card px-4">
          <input value={form.name} maxLength={60} placeholder="Group name" aria-label="Group name" onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT} />
        </label>
        <div className="-mt-1 pl-1 text-[12px] font-semibold text-muted-foreground">For a flat, a lunch club, or anyone you cook and shop with.</div>
        <div className="flex h-[54px] items-center justify-between rounded-[18px] bg-card px-3.5">
          <span className="text-[15px] font-extrabold">Currency</span>
          <CurrencyChips value={form.currency} onPick={(c) => setForm({ ...form, currency: c })} />
        </div>
        <div className="flex flex-col gap-1.5 rounded-[18px] bg-card px-3.5 pb-3 pt-1.5">
          <div className="pt-2 text-[15px] font-extrabold">Food that goes off</div>
          <WasteRadio value={form.waste} onPick={(w) => setForm({ ...form, waste: w })} />
        </div>
        {error ? <p role="alert" className="text-[13px] font-semibold text-[hsl(var(--cp-owe))]">{error}</p> : null}
        <button type="button" disabled={!ready} onClick={() => void create()} className="cv-press h-14 rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground disabled:opacity-40">
          {busy ? "Creating…" : "Create group"}
        </button>
        <Link href={MONEY_ADD_GROUP_HREF} onClick={onClose} className="cv-press flex h-11 items-center justify-center text-[14px] font-extrabold text-muted-foreground">Start from a Spliteco group</Link>
      </div>
    </CanvasPanel>
  );
}

/** Join a group: the link or code; once it reads, the group it opens and Join; or the red card. */
export function JoinGroupPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = React.useState("");
  const code = extractJoinCode(q);
  return (
    <CanvasPanel open={open} onClose={onClose} title="Join a group">
      <div className="flex flex-col gap-3">
        <label className="flex h-[54px] items-center rounded-[18px] bg-card px-4">
          <input value={q} placeholder="Link or code" aria-label="Link or code" autoComplete="off" onChange={(e) => setQ(e.target.value)} className={INPUT} />
        </label>
        <div className="-mt-1 pl-1 text-[12px] font-semibold text-muted-foreground">Paste the link someone sent you, or type its code.</div>
        {code ? <JoinFound key={code} code={code} onJoined={() => { setQ(""); onClose(); }} /> : q.trim().length >= 4 ? <JoinRed kind="bad" /> : null}
      </div>
    </CanvasPanel>
  );
}

/**
 * A join link's page in the new frame (`/join/<code>`, CV-17): the Main
 * board's Join, as a pushed screen — the round Back, "Join a group", the group
 * it opens with Join (or Open), or the red card. Arriving from sign-in it
 * joins at once and opens the group (`auto`, SI-5).
 */
export function CanvasJoinScreen({ code, auto }: { code: string | null; auto: boolean }) {
  const back = useBack();
  const router = useKitchenRouter();
  return (
    <div data-join="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-3">
      <header className="mb-1 flex items-center gap-3">
        <button type="button" onClick={back} aria-label="Back" className="cv-press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <h1 className={CV_SCREEN_TITLE}>Join a group</h1>
      </header>
      {code ? <JoinFound code={code} auto={auto} onJoined={() => {}} /> : <JoinRed kind="not_found" />}
      <button type="button" onClick={() => router.push("/money?sheet=join")} className="cv-press flex h-11 items-center justify-center text-[14px] font-extrabold text-muted-foreground">
        Enter a code
      </button>
    </div>
  );
}

function JoinRed({ kind }: { kind: JoinFailure | "bad" }) {
  const e = joinError(kind);
  return (
    <div role="alert" className="rounded-[18px] bg-[hsl(var(--cp-owe-tint))] p-3.5 text-[hsl(var(--cp-owe))]">
      <div className="text-[15px] font-extrabold">{e.title}</div>
      <div className="mt-0.5 text-[12px] font-semibold">{e.body}</div>
    </div>
  );
}

function JoinFound({ code, onJoined, auto = false }: { code: string; onJoined: () => void; auto?: boolean }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const router = useKitchenRouter();
  const preview = useApiQuery<JoinPreview>(qk.joinPreview(code), () => wrap(() => client.memberships.previewJoin(code)));
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<JoinFailure | null>(null);
  // From sign-in (SI-5, the link's page): the person already saw this group, so it joins once, with no second tap.
  const autoStarted = React.useRef(false);
  const joinRef = React.useRef<() => Promise<void>>(async () => {});
  React.useEffect(() => {
    if (!auto || autoStarted.current || !preview.data) return;
    autoStarted.current = true;
    void joinRef.current();
  }, [auto, preview.data]);

  if (preview.loading) return <p className="py-3 text-center text-[13px] font-semibold text-muted-foreground">Checking the link…</p>;
  if (preview.error) return <JoinRed kind={preview.error.code === "not_found" ? "not_found" : "error"} />;
  if (failed) return <JoinRed kind={failed} />;
  const g = preview.data!;
  const join = async () => {
    if (g.alreadyMember) {
      onJoined();
      router.push(groupPageHref(g.slug));
      return;
    }
    setBusy(true);
    const r = await wrap(() => client.memberships.join(code, { idempotencyKey: crypto.randomUUID() }));
    setBusy(false);
    if (!r.ok) {
      setFailed(joinFailureKind(r.error, r.status));
      return;
    }
    recordRecentGroup(r.data.slug);
    await qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: ["money"] });
    if (!r.data.alreadyMember) toast({ kind: "success", title: `You joined ${g.name}` });
    onJoined();
    if (auto) router.replace(groupPageHref(r.data.slug));
    else router.push(groupPageHref(r.data.slug));
  };
  joinRef.current = join;
  if (auto && busy) return <p role="status" className="py-3 text-center text-[13px] font-semibold text-muted-foreground">Joining {g.name}…</p>;
  return (
    <div className="cv-bump rounded-[22px] bg-card p-[18px] text-center">
      <div className="text-[13px] font-bold text-muted-foreground">{g.alreadyMember ? "You're already in" : "You're invited to join"}</div>
      <div className="mt-1 text-[22px] font-extrabold">{g.name}</div>
      <div className="cv-num text-[13px] font-semibold text-muted-foreground">{joinSub(g.memberCount)}</div>
      <button type="button" disabled={busy} onClick={() => void join()} className="cv-press mt-3.5 h-[52px] w-full rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground disabled:opacity-60">
        {g.alreadyMember ? "Open" : busy ? "Joining…" : "Join"}
      </button>
    </div>
  );
}
