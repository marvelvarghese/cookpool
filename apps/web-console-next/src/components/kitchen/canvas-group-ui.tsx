"use client";

import * as React from "react";
import Link from "./link";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import type { PublicOrganization, JoinPreview } from "@saas/contracts/membership";
import type { KitchenMember, WastePolicy } from "@saas/contracts/kitchen";
import { balanceView } from "@saas/spliteco-ui/balance";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, useApiQuery } from "@/lib/query";
import { forgetRecentGroup, recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { CV_CARD_FOOT, CV_LINE, CV_SCREEN_TITLE, CanvasFace, CanvasLineBody, CanvasLineTile, CanvasMorph, CanvasPanel, CanvasRowsCard, CanvasSplit, CanvasToggle, useDesk } from "../canvas/kit";
import { parseSplitOpen, withSplitOpen } from "../canvas/split";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor, groupIconFor } from "./food-icons";
import { useProfile } from "./data";
import { useBack } from "./back-ui";
import { useKitchenRouter } from "./transition-ui";
import { refreshLedger, useBalances, useGroupRole } from "./ledger-data";
import { ActivityFeed } from "./activity-feed";
import { GroupDishesPanel } from "./dish-ui";
import { memberLabel, type MemberNames } from "./members";
import { useMemberNames } from "./people-data";
import { usePantryItems } from "./pantry-data";
import { expiryChip, itemHref, leftText } from "./pantry";
import { useKitchenGroup } from "./kitchen-money-data";
import { namesOf } from "./kitchen-money-ui";
import { roleFromKitchen, type GroupRole } from "./groups";
import { GROUP_TABS, GROUP_TAB_ROWS, groupFaces, groupTabFrom, groupTabHref, type GroupTab } from "./group-page";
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
  groupAddRows,
  groupBalanceButton,
  groupPageHref,
  groupSettleLink,
  groupSheetFrom,
  groupSheetTitle,
  joinError,
  joinSub,
  leaveConfirm,
  linkText,
  memberActions,
  memberRoleWord,
  membersWord,
  moneyRowWords,
  simplifyLine,
  type Confirm,
  type GroupSheet,
  type MemberAction,
} from "./canvas-group";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
const ROUND = "cv-press flex h-11 items-center justify-center rounded-full bg-background";
const BAL = { get: "bg-[hsl(var(--cp-owed-tint))] text-[hsl(var(--cp-owed))]", owe: "bg-[hsl(var(--cp-owe-tint))] text-[hsl(var(--cp-owe))]", plain: "bg-background text-muted-foreground" } as const;
const SHEET_ROW = "cv-press flex w-full items-center gap-3 rounded-[18px] bg-card text-left";
const INPUT = "min-w-0 flex-1 border-0 bg-transparent text-[17px] font-extrabold text-foreground outline-none placeholder:text-muted-foreground";
const CAPS = "text-[12px] font-extrabold text-muted-foreground";

/**
 * cookpool-canvas CV-12: one group, the Main board's GROUP page. A white head
 * (radius 32 at the bottom): Back, Invite and the gear; the group's 64px tile,
 * its name (22, 800) and the faces with "n members" (they open Settings); the
 * balance button ("You get back ₹1,500 · Settle up ›", Money's Settle up).
 * Then Activity · Pantry · Money and one rows card with See all, and "+ Add
 * to {name}" at the bottom (not for a viewer). Every sheet is the kitchen
 * sheet: Add to, Invite people, Settings (name, members, rules, Leave,
 * Delete), a member's actions, and the confirm. `?tab=` keeps the tab and
 * `?sheet=invite|settings` opens a sheet (the old settings page lands here).
 * cookpool-desktop DK-9: from 1024px the head and tabs sit on the left and the open member on the
 * right (CanvasSplit, `?open=member:<id>`): a Money row or a member in Settings opens there, with
 * their balance and actions. The sheets stay the kit's dialogs (DK-3). Below 1024px nothing changes.
 */
export function CanvasGroup({ group }: { group: PublicOrganization }) {
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const { members, role, manager, canWrite } = useGroupRole(group.id, myId);
  const names = useMemberNames(members.data);
  const balances = useBalances(group.id);
  const router = useKitchenRouter();
  const back = useBack();
  const params = useSearchParams();
  const tab = groupTabFrom(params?.get("tab"));
  const [sheet, setSheet] = React.useState<GroupSheet | null>(() => groupSheetFrom(params?.get("sheet")));
  const [memberSel, setMemberSel] = React.useState<KitchenMember | null>(null);
  const [confirm, setConfirm] = React.useState<{ c: Confirm; run: (() => Promise<void> | void) | null } | null>(null);
  const [left, setLeft] = React.useState(false);
  const [latestAll, setLatestAll] = React.useState(false);
  const [latestMore, setLatestMore] = React.useState(false);
  const desk = useDesk();
  const [paneMember, setPaneMember] = React.useState<string | null>(() => parseSplitOpen(params?.get("open"), ["member"])?.id ?? null);
  const paneOpen = desk && paneMember ? `member:${paneMember}` : null;
  const paneSel = paneOpen ? members.data?.find((m) => m.subjectId === paneMember) ?? null : null;

  // A sheet named in the address opens once; the address then drops it, so Back or a reload does not open it again.
  React.useEffect(() => {
    if (!params?.get("sheet")) return;
    window.history.replaceState(window.history.state, "", withSplitOpen(groupTabHref(group.slug, tab), paneOpen));
  }, [params, group.slug, tab]);

  const ask = (c: Confirm, run: (() => Promise<void> | void) | null) => {
    setConfirm({ c, run });
    setSheet("confirm");
  };
  const close = () => setSheet(null);
  const pick = (next: GroupTab) => {
    if (next !== tab) router.replace(withSplitOpen(groupTabHref(group.slug, next), paneOpen), { scroll: false });
  };

  const myMinor = myId && balances.data ? balances.data.balances.find((b) => b.subjectId === myId)?.balanceMinor ?? 0 : null;
  const bal = balances.data && myMinor !== null ? groupBalanceButton(myMinor, balances.data.currency) : null;
  const ids = members.data?.map((m) => m.subjectId) ?? null;

  if (left) return <div aria-hidden className="min-h-dvh bg-background" />;

  return (
    <CanvasSplit open={paneOpen} label="Member" empty="Pick someone in Money or Settings">
    <main data-cv="screen" data-group="canvas" className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background pb-[120px] text-foreground min-[1024px]:min-h-full min-[1024px]:pb-6">
      <div className="rounded-b-[32px] bg-card px-5 pb-5 pt-4">
        <div className="cv-in flex items-center justify-between">
          <button type="button" onClick={back} aria-label="Back" className={cx(ROUND, "w-11")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSheet("invite")} aria-label="Invite people" className={cx(ROUND, "gap-1.5 px-3.5 text-[14px] font-extrabold")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 19c0-3-3-5-6-5s-6 2-6 5M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19 8v6M16 11h6" /></svg>
              Invite
            </button>
            <button type="button" onClick={() => setSheet("settings")} aria-label="Group settings" className={cx(ROUND, "w-11")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
            </button>
          </div>
        </div>
        <div className="cv-in mt-3 flex items-center gap-3.5">
          <FoodIcon name={groupIconFor(group.name)} tile={64} size={40} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[22px] font-extrabold">{group.name}</h1>
            <button type="button" onClick={() => setSheet("settings")} className="cv-press mt-1 flex items-center gap-2">
              <Faces ids={ids} myId={myId} names={names} />
              <span className="cv-num text-[13px] font-bold text-muted-foreground">{ids ? membersWord(ids.length) : ""}</span>
            </button>
          </div>
        </div>
        {bal ? (
          <Link href={groupSettleLink(group.id)} className={cx("cv-in cv-press cv-num mt-3.5 flex h-[52px] w-full items-center justify-between rounded-[18px] px-4 text-[15px] font-extrabold", BAL[bal.tone])}>
            <span>{bal.text}</span>
            <span>{bal.cta}</span>
          </Link>
        ) : (
          <div aria-hidden className="mt-3.5 h-[52px] rounded-[18px] bg-background" />
        )}
      </div>

      <div className="flex flex-col gap-3 px-5 pt-4">
        <div role="tablist" aria-label="Group sections" className="cv-in relative grid h-11 grid-cols-3 rounded-[14px] bg-[hsl(var(--cp-line))] p-1">
          <span aria-hidden="true" className="cv-seg-pill absolute left-1 top-1 h-9 rounded-[11px] bg-card" style={{ width: "calc((100% - 8px) / 3)", transform: `translateX(${GROUP_TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
          {GROUP_TABS.map((t) => (
            <button key={t.id} id={`group-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls="group-tab-panel" onClick={() => pick(t.id)} className="relative text-[14px] font-extrabold">
              {t.label}
            </button>
          ))}
        </div>
        <div id="group-tab-panel" role="tabpanel" aria-labelledby={`group-tab-${tab}`} className="cv-in flex flex-col gap-3">
          {tab === "activity" ? (
            <>
              <CanvasRowsCard
                footer={latestMore || latestAll ? <button type="button" aria-expanded={latestAll} onClick={() => setLatestAll(!latestAll)} className={CV_CARD_FOOT}>{latestAll ? "Show less" : "See all"}</button> : null}
              >
                <ActivityFeed orgId={group.id} slug={group.slug} meId={myId} canReverseAny={manager} canWrite={canWrite} limit={GROUP_TAB_ROWS} variant="canvas" expanded={latestAll} onHasMore={setLatestMore} />
              </CanvasRowsCard>
              <GroupDishesPanel orgId={group.id} meId={myId} names={names} limit={GROUP_TAB_ROWS} heading={{ id: "group-dishes", title: "Dishes" }} />
            </>
          ) : tab === "pantry" ? (
            <PantryRows orgId={group.id} />
          ) : (
            <MoneyRows group={group} myId={myId} {...(desk ? { onOpen: setPaneMember } : {})} />
          )}
        </div>
      </div>

      {canWrite ? (
        <button type="button" onClick={() => setSheet("add")} aria-haspopup="dialog" className="cv-press fixed inset-x-5 bottom-[calc(24px+env(safe-area-inset-bottom))] z-30 mx-auto h-[58px] max-w-[440px] rounded-[20px] bg-primary text-[17px] font-extrabold text-primary-foreground shadow-[var(--cp-shadow-nav)] min-[1024px]:sticky min-[1024px]:bottom-6 min-[1024px]:mt-auto min-[1024px]:w-[calc(100%-40px)]">
          + Add to {group.name}
        </button>
      ) : null}

      <CanvasPanel open={sheet !== null} onClose={close} title={sheet ? groupSheetTitle(sheet, group.name, sheet === "member" && memberSel ? memberLabel(memberSel.subjectId, myId, names) : confirm?.c.title ?? "") : ""}>
        {sheet === "add" ? (
          <div className="flex flex-col gap-2">
            {groupAddRows(group).map((a) => (
              <Link key={a.id} href={a.href} onClick={close} className={cx(SHEET_ROW, "px-3.5 py-3")}>
                <FoodIcon name={a.icon} tile={44} size={28} />
                <span className="flex-1"><span className="block text-[15px] font-extrabold">{a.label}</span><span className="block text-[12px] font-semibold text-muted-foreground">{a.sub}</span></span>
              </Link>
            ))}
          </div>
        ) : sheet === "invite" ? (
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
              // DK-9: at desktop a member opens in the pane, beside the page.
              if (desk) {
                setPaneMember(m.subjectId);
                setSheet(null);
                return;
              }
              setMemberSel(m);
              setSheet("member");
            }}
            ask={ask}
            onLeft={() => setLeft(true)}
          />
        ) : sheet === "member" && memberSel ? (
          <MemberSheet group={group} member={memberSel} myRole={role} myId={myId} names={names} ask={ask} onDone={() => setSheet("settings")} />
        ) : sheet === "confirm" && confirm ? (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] font-semibold leading-normal text-muted-foreground">{confirm.c.body}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={close} className={cx("cv-press h-[52px] rounded-[18px] bg-card text-[15px] font-extrabold", !confirm.c.yes && "col-span-2")}>{confirm.c.yes ? "Cancel" : "OK"}</button>
              {confirm.c.yes ? (
                <ConfirmYes label={confirm.c.yes} danger={confirm.c.danger} run={confirm.run} />
              ) : null}
            </div>
          </div>
        ) : null}
      </CanvasPanel>

      {/* DK-9: the open member in the pane: their face, role and balance, then what you can do. */}
      {desk ? (
        <CanvasMorph open={!!paneSel} from={null} label={paneSel ? memberLabel(paneSel.subjectId, myId, names) : "Member"} onClose={() => setPaneMember(null)}>
          {paneSel ? (
            <MemberPane group={group} member={paneSel} myRole={role} myId={myId} names={names} ask={ask} onClose={() => setPaneMember(null)} />
          ) : null}
        </CanvasMorph>
      ) : null}
    </main>
    </CanvasSplit>
  );
}

/** DK-9: a member at desktop, in the pane: the head (face, name, role), what is between you, then MemberSheet's actions. */
function MemberPane({ group, member, myRole, myId, names, ask, onClose }: {
  group: PublicOrganization; member: KitchenMember; myRole: GroupRole | null; myId: string | null; names: MemberNames; ask: (c: Confirm, run: () => Promise<void>) => void; onClose: () => void;
}) {
  const name = memberLabel(member.subjectId, myId, names);
  const read = useKitchenGroup(group.id);
  const kitchenNames = React.useMemo(() => namesOf(read.data ?? null), [read.data]);
  const view = React.useMemo(() => (read.data ? balanceView(read.data, myId, kitchenNames) : null), [read.data, myId, kitchenNames]);
  const row = view?.rows.find((r) => r.subjectId === member.subjectId) ?? null;
  const w = row && view ? moneyRowWords(row.amountMinor, view.currency) : null;
  return (
    <div data-group-pane="member" className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-8 pb-8 pt-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onClose} aria-label="Close" className={cx(ROUND, "w-11")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="flex flex-col items-center gap-2 text-center">
        <CanvasFace name={name} size={72} />
        <h2 className="max-w-full truncate text-[22px] font-extrabold">{name}</h2>
        <span className="text-[13px] font-bold text-muted-foreground">{memberRoleWord(roleFromKitchen(member.role))}</span>
        {w ? <span className={cx("cv-num rounded-full px-3 py-1 text-[13px] font-extrabold", BAL[w.tone === "get" ? "get" : w.tone === "owe" ? "owe" : "plain"])}>{w.amount ? `${w.sub} · ${w.amount}` : w.sub}</span> : null}
      </div>
      <MemberSheet group={group} member={member} myRole={myRole} myId={myId} names={names} ask={ask} onDone={onClose} />
    </div>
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

/** The head's faces: 26px, overlapping, ringed in white; you first, at most four. */
function Faces({ ids, myId, names }: { ids: readonly string[] | null; myId: string | null; names: MemberNames }) {
  if (!ids) return <span aria-hidden className="h-[26px] w-20 rounded-full bg-background" />;
  const { shown } = groupFaces(ids, myId);
  return (
    <span className="flex pl-2" aria-hidden="true">
      {shown.map((s) => (
        <span key={s} className="-ml-2 rounded-full shadow-[0_0_0_2px_hsl(var(--card))]">
          <CanvasFace name={memberLabel(s, myId, names)} size={26} me={s === myId} />
        </span>
      ))}
    </span>
  );
}

/** Pantry: the group's items, soonest use-by first; three, then See all (Kitchen on this pantry). */
function PantryRows({ orgId }: { orgId: string }) {
  const items = usePantryItems(orgId);
  const list = items.data?.items ?? [];
  return (
    <CanvasRowsCard footer={<Link href={`/pantry?pantry=${encodeURIComponent(orgId)}`} className={CV_CARD_FOOT}>See all</Link>}>
      {items.loading && !items.data ? (
        <p className="flex min-h-[62px] items-center text-sm text-muted-foreground">Loading the pantry…</p>
      ) : items.error && !items.data ? (
        <button type="button" onClick={items.reload} className="flex min-h-[62px] w-full items-center text-sm text-muted-foreground">Couldn&apos;t load the pantry. Try again</button>
      ) : list.length === 0 ? (
        <p className="flex min-h-[62px] items-center text-sm text-muted-foreground">Nothing in the pantry</p>
      ) : (
        <ul className="flex flex-col [&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
          {list.slice(0, GROUP_TAB_ROWS).map((item) => {
            const chip = expiryChip(item);
            return (
              <li key={item.id}>
                <Link href={itemHref(item)} className={cx(CV_LINE, "cv-press")}>
                  <CanvasLineBody
                    leading={<CanvasLineTile icon={foodIconFor(item.name)} />}
                    title={item.name}
                    sub={`${leftText(item)} left${chip ? ` · ${chip.label}` : ""}`}
                    amount={chip?.tone === "expired" ? chip.label : undefined}
                    tone="waste"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </CanvasRowsCard>
  );
}

/** Money: everyone with what is between you two in the Kitchen plan; three, then See all (Money, this group). */
function MoneyRows({ group, myId, onOpen }: { group: PublicOrganization; myId: string | null; onOpen?: (subjectId: string) => void }) {
  const read = useKitchenGroup(group.id);
  const kitchenNames = React.useMemo(() => namesOf(read.data ?? null), [read.data]);
  const view = React.useMemo(() => (read.data ? balanceView(read.data, myId, kitchenNames) : null), [read.data, myId, kitchenNames]);
  const rows = view?.rows ?? [];
  return (
    <CanvasRowsCard footer={<Link href={`/money?group=${encodeURIComponent(group.id)}`} className={CV_CARD_FOOT}>See all</Link>}>
      {read.loading && !read.data ? (
        <p className="flex min-h-[62px] items-center text-sm text-muted-foreground">Loading the balances…</p>
      ) : read.error || !view ? (
        <button type="button" onClick={read.reload} className="flex min-h-[62px] w-full items-center text-sm text-muted-foreground">Couldn&apos;t load the balances. Try again</button>
      ) : rows.length === 0 ? (
        <p className="flex min-h-[62px] items-center text-sm text-muted-foreground">No one else here yet</p>
      ) : (
        <ul className="flex flex-col [&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
          {rows.slice(0, GROUP_TAB_ROWS).map((r) => {
            const w = moneyRowWords(r.amountMinor, view.currency);
            return (
              <li key={r.subjectId}>
                {onOpen ? (
                  // DK-9: at desktop the row opens the member in the pane.
                  <button type="button" onClick={() => onOpen(r.subjectId)} aria-label={`${r.name}: ${r.text}`} className={cx(CV_LINE, "cv-press w-full text-left")}>
                    <CanvasLineBody leading={<CanvasFace name={r.name} size={40} />} title={r.name} sub={w.sub} amount={w.amount || undefined} tone={w.tone} />
                  </button>
                ) : (
                <Link href={`/people/${encodeURIComponent(r.subjectId)}`} aria-label={`${r.name}: ${r.text}`} className={cx(CV_LINE, "cv-press")}>
                  <CanvasLineBody leading={<CanvasFace name={r.name} size={40} />} title={r.name} sub={w.sub} amount={w.amount || undefined} tone={w.tone} />
                </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CanvasRowsCard>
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
  onLeft: () => void;
}) {
  const { group, myId, role, manager, names } = p;
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const router = useKitchenRouter();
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
        p.ask({ title: "Settle up first", body: "You can leave once nobody owes anybody between you and the group.", yes: "Settle up", danger: false }, async () => router.push(groupSettleLink(group.id)));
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
    router.replace("/money");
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
    router.replace("/money");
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
