"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSimplifyToggle } from "./simplify-toggle";
import type { SplitecoGroupResponse, SplitecoPersonBalance } from "@saas/contracts/spliteco";
import { currencySymbol, formatShort } from "@saas/spliteco-ui/money";
import { canRemind, upiLink } from "@saas/spliteco-ui/settle";
import { recordPayments, type SettleMethod } from "@saas/spliteco-ui/settle-box";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";
import { CanvasMorph, CanvasPanel, CanvasSplit, CanvasRadioRows, CanvasSegmented, CanvasSheet, CanvasToast, CanvasToggle, CanvasFace, morphFromElement, type MorphFrom } from "../canvas/kit";
import { useGroups, useProfile } from "./data";
import { isKitchenGroup, manageRights } from "./money-manage";
import { idempotencyKeys, moneyGroupHref, settleApiFor } from "./money-native";
import { groupPageHref } from "./canvas-group";
import { JoinGroupPanel, NewGroupPanel } from "./canvas-group-ui";
import { useKitchenRouter } from "./transition-ui";
import {
  amountMinorOf,
  amountText,
  balanceCard,
  cleanAmount,
  groupHead,
  groupPayment,
  groupRows,
  mainCurrency,
  nameIn,
  namesOf,
  owedIn,
  owedWith,
  paidToast,
  payHint,
  personHead,
  personLines,
  personPayment,
  personRows,
  saveLabel,
  settleRows,
  settleSubtitle,
  type MoneyList,
  type PairRow,
  sharedSplitRows,
  splitDetail,
} from "./canvas-money";
import { BalanceCard, DetailButtons, DetailHead, DetailLabel, DetailLine, MoneyRow, MoneyTitle, PayForm, PaySave, SettleHead, SettlePick, SplitDetailBody, SplitLine } from "./canvas-money-views";

/**
 * Money, the Main board's (cookpool-canvas CV-10): the balance card, People |
 * Groups, rows that grow into a person or a group, and Settle up (suggested
 * payments, then Record a payment). Every write is the shared settle box's:
 * anyone records any payment on trust (TM-14), naming who paid (TM-20); a
 * group's suggestions are its plan, simplified or not as the group is set.
 */

type Detail = { kind: "person" | "group"; id: string; from: MorphFrom | null } | null;

interface Settle {
  on: boolean;
  step: "pick" | "pay";
  /** Opened straight onto Record a payment: Back closes it. */
  direct: boolean;
  /** A group's settle; else a person's (`personId`). */
  groupId: string | null;
  personId: string | null;
  from: string;
  to: string;
  amount: string;
  method: SettleMethod;
  note: string;
  upiOpened: boolean;
}

const CLOSED: Settle = { on: false, step: "pick", direct: false, groupId: null, personId: null, from: "", to: "", amount: "", method: "upi", note: "", upiOpened: false };

export interface CanvasMoneyProps {
  list?: MoneyList;
  /** Opens a person's page (`/money/people/<id>`). */
  personId?: string | null;
  /** Opens Record a payment in a group to one person (`/money/settle?group=&to=`). */
  settle?: { groupId: string; toId: string } | null;
  /** CV-12: a group grown open (`/money?group=`), with its Settle up (`&settle=1`): the group page's balance button. */
  group?: { id: string; settle: boolean } | null;
  /** CV-12: the New group or Join sheet open (`?sheet=`). */
  sheet?: "new" | "join" | null;
}

export function CanvasMoney({ list: firstList = "people", personId = null, settle: firstSettle = null, group: firstGroup = null, sheet: firstSheet = null }: CanvasMoneyProps) {
  const { client } = useSession();
  const qc = useQueryClient();
  const router = useKitchenRouter();
  const meId = useProfile().data?.id ?? null;
  const keys = React.useMemo(() => idempotencyKeys(), []);
  const api = React.useMemo(() => settleApiFor(client, keys), [client, keys]);

  const groups = useQuery({ queryKey: qk.moneyGroups(), queryFn: async () => (await client.spliteco.groups()).groups });
  const balances = useQuery({ queryKey: ["money", "balances"], queryFn: () => client.spliteco.balances() });
  const people = React.useMemo(() => balances.data?.people ?? [], [balances.data]);

  const [list, setList] = React.useState<MoneyList>(firstList);
  const [detail, setDetail] = React.useState<Detail>(personId ? { kind: "person", id: personId, from: null } : firstGroup ? { kind: "group", id: firstGroup.id, from: null } : null);
  const [st, setSt] = React.useState<Settle>(firstGroup?.settle ? { ...CLOSED, on: true, groupId: firstGroup.id } : CLOSED);
  const [groupSheet, setGroupSheet] = React.useState<"new" | "join" | null>(firstSheet);
  const orgs = useGroups();
  const [picker, setPicker] = React.useState<"from" | "to" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const groupId = st.on && st.groupId ? st.groupId : detail?.kind === "group" ? detail.id : null;
  const group = useQuery({ queryKey: qk.moneyGroup(groupId ?? ""), queryFn: () => client.spliteco.group(groupId ?? ""), enabled: !!groupId });
  const g: SplitecoGroupResponse | null = group.data && group.data.group.id === groupId ? group.data : null;

  // A person's page lists every split the two share (the owner's ask after CV-17); one opens in full.
  const friendId = detail?.kind === "person" ? detail.id : null;
  const friend = useQuery({ queryKey: ["money", "friend", friendId ?? ""], queryFn: () => client.spliteco.friend(friendId ?? ""), enabled: !!friendId });
  const shared = friend.data && friend.data.friend.subjectId === friendId ? friend.data.expenses : [];
  const [openSplit, setOpenSplit] = React.useState<string | null>(null);
  const splitNames = React.useMemo(() => {
    const m = new Map<string, string | null>(people.map((p) => [p.subjectId, p.name]));
    if (friend.data) m.set(friend.data.friend.subjectId, friend.data.friend.name);
    return m;
  }, [people, friend.data]);
  const openExpense = shared.find((e) => e.id === openSplit) ?? null;
  const openView = openExpense ? splitDetail(openExpense, splitNames, meId) : null;

  // A settle link (`/money/settle?group=&to=`) opens Record a payment once the group is read.
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (!firstSettle || opened.current || !meId) return;
    opened.current = true;
    setSt({ ...CLOSED, on: true, step: "pay", direct: true, groupId: firstSettle.groupId, from: meId, to: firstSettle.toId, method: "upi" });
  }, [firstSettle, meId]);

  const refresh = () => void qc.invalidateQueries({ queryKey: ["money"] });
  const currency = mainCurrency(groups.data ?? []);
  const card = balanceCard(people, currency);
  const rows = list === "people" ? personRows(people) : groupRows(groups.data ?? []);
  const person: SplitecoPersonBalance | null = detail?.kind === "person" ? people.find((p) => p.subjectId === detail.id) ?? null : st.personId ? people.find((p) => p.subjectId === st.personId) ?? null : null;
  const settlePerson = st.personId ? people.find((p) => p.subjectId === st.personId) ?? null : null;

  // Names and what is owed, in the open settle's group or with its person.
  const names: Map<string, string | null> = g ? namesOf(g) : new Map(settlePerson ? [[settlePerson.subjectId, settlePerson.name]] : []);
  const who = (id: string) => nameIn(names, id, meId);
  const settleCurrency = g ? g.group.currency : settlePerson ? settlePerson.balances.find((b) => b.amountMinor !== 0)?.currency ?? currency : currency;
  const owed = !st.on || !meId ? 0 : g ? owedIn(g.plan, st.from, st.to) : settlePerson ? owedWith(settlePerson, meId, st.from, st.to, settleCurrency) : 0;
  const amountMinor = amountMinorOf(st.amount);
  const fromName = who(st.from);
  const toName = who(st.to);
  const fromMe = st.from === meId;
  const vpa = g ? g.upi.find((u) => u.subjectId === st.to)?.upiVpa ?? null : settlePerson?.upiVpa ?? null;
  const upiUrl = fromMe && st.method === "upi" ? upiLink({ vpa, name: toName, amountMinor, note: st.note, currency: settleCurrency }) : null;

  const open = (r: { id: string }, el: HTMLElement) => setDetail({ kind: list === "people" ? "person" : "group", id: r.id, from: morphFromElement(el) });
  const pay = (from: string, to: string, amountMinorText: string, direct: boolean, ctx: { groupId: string | null; personId: string | null }) =>
    setSt({ ...CLOSED, on: true, step: "pay", direct, ...ctx, from, to, amount: amountMinorText, method: from === meId ? "upi" : "cash" });

  const settleFromDetail = () => {
    if (!meId || !detail) return;
    if (detail.kind === "group") {
      setSt({ ...CLOSED, on: true, groupId: detail.id });
      return;
    }
    if (!person) return;
    const net = person.balances.find((b) => b.amountMinor !== 0)?.amountMinor ?? 0;
    const toMe = net > 0;
    pay(toMe ? person.subjectId : meId, toMe ? meId : person.subjectId, net ? amountText(Math.abs(net)) : "", true, { groupId: null, personId: person.subjectId });
  };

  const remind = async () => {
    if (!person) return;
    if (!canRemind(person.lastRemindedAt, new Date())) {
      setToast(`You reminded ${personHead(person).name} today`);
      return;
    }
    try {
      await client.spliteco.remind({ to: person.subjectId });
      setToast(`Reminded ${personHead(person).name}`);
      refresh();
    } catch {
      setToast("Couldn't send the reminder");
    }
  };

  const members: string[] = g ? g.members.map((m) => m.subjectId) : settlePerson && meId ? [meId, settlePerson.subjectId] : [];
  const prefill = (from: string, to: string) => {
    const o = g ? owedIn(g.plan, from, to) : settlePerson && meId ? owedWith(settlePerson, meId, from, to, settleCurrency) : 0;
    return o ? amountText(o) : "";
  };

  const save = async () => {
    if (!meId || !(amountMinor > 0) || st.from === st.to || busy) return;
    if (upiUrl && !st.upiOpened) {
      setSt({ ...st, upiOpened: true });
      window.location.assign(upiUrl);
      return;
    }
    const reqs = g ? groupPayment(g.group.id, st.from, st.to, amountMinor, st.method, meId, st.note) : settlePerson ? personPayment(settlePerson, meId, st.from, amountMinor, st.method, settleCurrency, st.note) : [];
    if (!reqs.length) return;
    setBusy(true);
    const out = await recordPayments(api, reqs);
    setBusy(false);
    if (out.failed.length) {
      setToast(out.failed[0]?.message ?? "Couldn't record this");
      return;
    }
    setToast(paidToast(fromName, toName, amountMinor, settleCurrency));
    setSt(st.direct ? { ...st, on: false } : { ...st, step: "pick", amount: "", note: "", upiOpened: false });
    refresh();
  };

  const back = () => (st.step === "pay" && !st.direct ? setSt({ ...st, step: "pick" }) : setSt({ ...st, on: false }));
  const pick = (r: PairRow) => pay(r.fromId, r.toId, amountText(r.amountMinor), false, { groupId: st.groupId, personId: null });
  const sr = g && meId ? settleRows(g, meId) : { mine: [], others: [] };
  const simplify = g?.settings.simplifyDebts !== false;
  const { set: setSimplify, busy: simplifyBusy } = useSimplifyToggle(g?.group.id ?? null);
  const groupSummary = detail?.kind === "group" ? (groups.data ?? []).find((x) => x.id === detail.id) ?? g?.group ?? null : null;

  return (
    <CanvasSplit open={detail ? `${detail.kind}:${detail.id}` : null} label="Details" empty="Pick a person or a group">
    <main data-cv="screen" data-money="canvas" className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background pb-[110px] text-foreground min-[1024px]:min-h-full min-[1024px]:pb-8">
      <div className="cv-rise flex flex-col gap-4 px-5 pt-5">
        <MoneyTitle groups={list === "groups"} onJoin={() => setGroupSheet("join")} onNew={() => setGroupSheet("new")} />
        <BalanceCard view={card} />
        <CanvasSegmented label="Money" options={[{ value: "people", label: "People" }, { value: "groups", label: "Groups" }]} value={list} onChange={setList} />
      </div>
      <div className="mt-2.5 flex flex-col px-3">
        {(list === "people" ? balances.isError : groups.isError) ? (
          <div className="p-5 text-center text-[14px] font-semibold text-muted-foreground">
            Couldn&apos;t load your money.{" "}
            <button type="button" className="font-extrabold text-primary" onClick={() => void (list === "people" ? balances.refetch() : groups.refetch())}>Try again</button>
          </div>
        ) : rows.length === 0 && !(list === "people" ? balances.isLoading : groups.isLoading) ? (
          <div className="p-5 text-center text-[14px] font-semibold text-muted-foreground">{list === "people" ? "No one to split with yet. Add a bill to a group." : "No groups yet. Make one with + New."}</div>
        ) : (
          rows.map((r) => <div key={r.id} className="cv-rise"><MoneyRow row={r} onOpen={(el) => open(r, el)} /></div>)
        )}
      </div>

      {/* A person or a group grows out of its row. */}
      <CanvasMorph open={!!detail} from={detail?.from ?? null} label="Details" onClose={() => setDetail(null)}>
        {detail?.kind === "person" && person ? (
          <>
            <DetailHead name={personHead(person).name} icon={null} amount={personHead(person).amount} word={personHead(person).word} tone={personHead(person).tone} onBack={() => setDetail(null)} />
            <div className="flex flex-col gap-1.5 px-5 pb-6 pt-[18px] min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[640px] min-[1024px]:px-8">
              {personLines(person).map((l) => <DetailLine key={l.id} name={l.name} when={l.when} amount={l.amount} icon={l.icon} />)}
              <DetailLabel>Shared splits{shared.length ? ` · ${shared.length}` : ""}</DetailLabel>
              {friend.isLoading ? <div className="py-3 text-[13px] font-semibold text-muted-foreground">Reading your splits…</div> : null}
              {friend.isError ? <button type="button" onClick={() => void friend.refetch()} className="py-3 text-left text-[13px] font-bold text-primary">Couldn&apos;t read them · Try again</button> : null}
              {friend.data && shared.length === 0 ? <div className="py-3 text-[13px] font-semibold text-muted-foreground">No splits together yet</div> : null}
              {sharedSplitRows(shared).map((r) => <SplitLine key={r.id} {...r} onOpen={() => setOpenSplit(r.id)} />)}
            </div>
            <DetailButtons second={personHead(person).second} onSecond={() => (personHead(person).second === "Remind" ? void remind() : setDetail(null))} onSettle={settleFromDetail} />
          </>
        ) : detail?.kind === "group" && groupSummary ? (
          <>
            <DetailHead name={groupSummary.name} icon={groupRows([groupSummary])[0]?.icon ?? null} amount={groupHead(groupSummary).amount} word={groupHead(groupSummary).word} tone={groupHead(groupSummary).tone} onBack={() => setDetail(null)} />
            <div className="flex flex-col gap-1.5 px-5 pb-6 pt-[18px] min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[640px] min-[1024px]:px-8">
              {g ? (
                <div className="flex min-h-14 items-center gap-3 py-2">
                  <div className="min-w-0 flex-1"><div className="text-[15px] font-bold">Simplify debts</div><div className="text-[12px] font-semibold text-muted-foreground">{simplify ? "Fewest payments: we combine who owes whom" : "Pay back exactly who you owe"}</div></div>
                  <CanvasToggle label="Simplify debts" checked={simplify} busy={simplifyBusy} onChange={async (on) => {
                    if (!manageRights(g).simplify) { setToast("Only owners and admins can change this"); return; }
                    if ((await setSimplify(on)) === "failed") setToast("Couldn't save");
                  }} />
                </div>
              ) : null}
              {(g?.balances ?? []).filter((b) => b.balanceMinor !== 0).map((b) =>
                b.subjectId !== meId && people.some((p) => p.subjectId === b.subjectId) ? (
                  <button key={b.subjectId} type="button" className="cv-press block w-full text-left" onClick={() => setDetail({ kind: "person", id: b.subjectId, from: null })}>
                    <DetailLine name={who(b.subjectId)} face={who(b.subjectId)} when={b.balanceMinor > 0 ? "gets back" : "owes"} amount={formatShort(Math.abs(b.balanceMinor), groupSummary.currency)} ink={b.balanceMinor > 0 ? "get" : "owe"} />
                  </button>
                ) : (
                  <DetailLine key={b.subjectId} name={who(b.subjectId)} face={who(b.subjectId)} when={b.balanceMinor > 0 ? "gets back" : "owes"} amount={formatShort(Math.abs(b.balanceMinor), groupSummary.currency)} ink={b.balanceMinor > 0 ? "get" : "owe"} />
                ),
              )}
            </div>
            {/* CV-12: a Cookpool group opens its full page (members, invite, rules, its pantry); others keep Manage. */}
            {(() => {
              const slug = isKitchenGroup(groupSummary) ? (orgs.data ?? []).find((o) => o.id === groupSummary.id)?.slug ?? null : null;
              return slug
                ? <DetailButtons second="Open group" onSecond={() => router.push(groupPageHref(slug))} onSettle={settleFromDetail} />
                : <DetailButtons second="Manage" onSecond={() => router.push(moneyGroupHref(groupSummary.id))} onSettle={settleFromDetail} />;
            })()}
          </>
        ) : null}
      </CanvasMorph>

      {/* Settle up: suggested payments, then Record a payment. */}
      <CanvasMorph open={st.on} from={detail?.from ?? null} label="Settle up" onClose={() => setSt((cur) => ({ ...cur, on: false }))}>
        <div className="flex flex-1 flex-col bg-background">
          <div className="flex flex-col gap-3.5 px-5 pb-6 pt-4 min-[1024px]:mx-auto min-[1024px]:w-full min-[1024px]:max-w-[640px] min-[1024px]:px-8 min-[1024px]:pt-6">
            <SettleHead title={st.step === "pay" ? "Record a payment" : "Settle up"} sub={g ? (st.step === "pay" ? g.group.name : settleSubtitle(g.group.name, simplify)) : settlePerson ? personHead(settlePerson).name : ""} onBack={back} />
            {st.step === "pick" ? (
              <SettlePick mine={sr.mine} others={sr.others} onPick={pick} onCustom={() => meId && pay(meId, members.find((m) => m !== meId) ?? meId, "", false, { groupId: st.groupId, personId: null })} />
            ) : (
              <PayForm
                from={fromName}
                to={toName}
                amount={st.amount}
                currencySymbol={currencySymbol(settleCurrency)}
                hint={payHint({ from: fromName, to: toName, owedMinor: owed, amountMinor, currency: settleCurrency })}
                allLabel={owed > 0 && amountMinor !== owed ? `All ${formatShort(owed, settleCurrency)}` : null}
                method={st.method}
                note={st.note}
                upiNote={!!upiUrl}
                onPickFrom={() => setPicker("from")}
                onPickTo={() => setPicker("to")}
                onSwap={() => setSt({ ...st, from: st.to, to: st.from, amount: prefill(st.to, st.from) || st.amount, upiOpened: false })}
                onAmount={(t) => setSt({ ...st, amount: cleanAmount(t), upiOpened: false })}
                onAll={() => setSt({ ...st, amount: amountText(owed) })}
                onMethod={(m) => setSt({ ...st, method: m, upiOpened: false })}
                onNote={(t) => setSt({ ...st, note: t })}
              />
            )}
          </div>
          {st.step === "pay" ? (
            <PaySave label={saveLabel({ amountMinor, same: st.from === st.to, method: st.method, upiApp: !!upiUrl, upiOpened: st.upiOpened, currency: settleCurrency })} ready={amountMinor > 0 && st.from !== st.to && !!meId} busy={busy} onSave={() => void save()} />
          ) : null}
        </div>
      </CanvasMorph>

      <CanvasSheet open={picker !== null} onClose={() => setPicker(null)} title={picker === "from" ? "Who paid?" : "Who got the money?"}>
        <CanvasRadioRows
          label={picker === "from" ? "Who paid?" : "Who got the money?"}
          value={picker === "from" ? st.from : st.to}
          options={members.map((id) => ({ value: id, label: who(id), leading: <CanvasFace name={who(id)} size={40} me={id === meId} /> }))}
          onChange={(id) => {
            const from = picker === "from" ? id : st.from;
            const to = picker === "to" ? id : st.to;
            setSt({ ...st, from, to, amount: prefill(from, to), upiOpened: false });
            setPicker(null);
          }}
        />
      </CanvasSheet>
      <CanvasPanel open={!!openView} onClose={() => setOpenSplit(null)} title={openView?.title ?? "Split"} height="78%">{/* DK-8: from 1024px the kit's centred dialog (DK-3). */}
        {openView ? <SplitDetailBody total={openView.total} sub={openView.sub} how={openView.how} paid={openView.paid} shares={openView.shares} /> : null}
      </CanvasPanel>
      <NewGroupPanel open={groupSheet === "new"} onClose={() => setGroupSheet(null)} />
      <JoinGroupPanel open={groupSheet === "join"} onClose={() => setGroupSheet(null)} />
      <CanvasToast message={toast} />
    </main>
    </CanvasSplit>
  );
}
