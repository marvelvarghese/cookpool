"use client";

import * as React from "react";
import type { PublicOrganization } from "@saas/contracts/membership";
import { CanvasChoiceRows, CanvasFace, CanvasGlyph, CanvasPanel, CanvasPickRow, CanvasStepper, CV_HEADING } from "../canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { billIconFor } from "./food-icons";
import { useGroups, useProfile } from "./data";
import { useAddExpense, useBalances, useGroupRole } from "./ledger-data";
import { useMemberNames, useMyRoles } from "./people-data";
import { memberLabel, sortMembers, type MemberNames } from "./members";
import { currencyPrefix } from "./money";
import { recordRecentGroup, useRecentGroupSlugs } from "@/lib/recent-groups";
import { useBack } from "./back-ui";
import { useKitchenRouter } from "./transition-ui";
import { BOUGHT_HREF } from "./nav";
import { EXPENSE_TITLE_MAX, MAX_SHARES, SPLIT_WAYS, expenseToast, initialExpenseForm, previewExpense, stepShares, type ExpenseForm } from "./expense-form";
import { billSaveLabel, billStatus, billToast, cleanBillAmount, groupLine, methodName, personLine } from "./canvas-bill";
import type { SplitMode } from "@saas/contracts/kitchen";

/**
 * cookpool-canvas CV-11: Paid a bill, the Main board's ("ADD grows from the
 * +"). One screen: the round close and "Paid a bill", the amount (56, 800),
 * What was it for? with its icon, the In / Paid by / Split rows (each opens
 * the kitchen sheet: Which group?, Who paid?, How to split with its five
 * ways), the people as the way asks (a tick, an amount, a % or − shares +),
 * and the one Save at the bottom. It opens Equally. The group is picked here
 * (In), so the + goes straight in. Saving posts through `useAddExpense` (the
 * Undo toast) and lands on Money.
 * DK-8: from 1024px a centred 720px page (not a dialog: it is its own address), the Save held at its foot.
 */
export function CanvasBill({ slug }: { slug: string | null }) {
  const groups = useGroups();
  const { roles } = useMyRoles();
  const writable = React.useMemo(() => (groups.data ?? []).filter((g) => roles.get(g.id) !== "viewer"), [groups.data, roles]);
  const [picked, setPicked] = React.useState<string | null>(slug);
  const recent = useRecentGroupSlugs();
  // The + comes in with no group (BILL_ANY): the last group you were in, or the first.
  const group = writable.find((g) => g.slug === picked) ?? writable.find((g) => recent.includes(g.slug)) ?? writable[0] ?? null;
  const [amount, setAmount] = React.useState("");
  const [title, setTitle] = React.useState("");
  const close = useBack();

  React.useEffect(() => {
    if (group) recordRecentGroup(group.slug);
  }, [group]);

  const pick = (next: string) => {
    setPicked(next);
    // The address follows the group, without a step on Back.
    window.history.replaceState(window.history.state, "", `/groups/${encodeURIComponent(next)}/expense`);
  };

  return (
    <div data-cv="bill" className="cv-rise mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-3.5 bg-background pb-36 text-foreground min-[1024px]:max-w-[720px] min-[1024px]:pb-0 min-[1024px]:pt-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={close} aria-label="Close" className="cv-press flex h-11 w-11 items-center justify-center rounded-full bg-card">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <h1 className="text-[17px] font-extrabold">Paid a bill</h1>
        <span className="w-11" />
      </div>
      {groups.loading || (!group && groups.fetching) ? (
        <p className="py-10 text-center text-[13px] font-semibold text-muted-foreground">Loading your groups…</p>
      ) : !group ? (
        <p className="py-10 text-center text-[15px] font-bold">{groups.error ? "Couldn’t load your groups." : "No group to add a bill to yet."}</p>
      ) : (
        <BillLoader key={group.id} group={group} groups={writable} onPick={pick} amount={amount} onAmount={setAmount} title={title} onTitle={setTitle} />
      )}
    </div>
  );
}

interface BillShared {
  group: PublicOrganization;
  groups: readonly PublicOrganization[];
  onPick: (slug: string) => void;
  amount: string;
  onAmount: (v: string) => void;
  title: string;
  onTitle: (v: string) => void;
}

/** Who can be on the bill: the group's balances (anyone still owing or owed), narrowed to who is still in. */
function BillLoader(p: BillShared) {
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const balances = useBalances(p.group.id);
  const { members, roleKnown, canWrite } = useGroupRole(p.group.id, myId);
  const names = useMemberNames(members.data);
  const roster = React.useMemo(() => {
    if (!balances.data) return null;
    let ids = balances.data.balances.map((b) => b.subjectId);
    if (members.data) {
      const active = new Set(members.data.map((m) => m.subjectId));
      ids = [...ids.filter((id) => active.has(id)), ...[...active].filter((id) => !ids.includes(id))];
    }
    return sortMembers(ids, myId, names);
  }, [balances.data, members.data, myId, names]);

  if (profile.loading || balances.loading || !roleKnown) return <BillFields {...p} roster={null} myId={myId} currency="INR" names={names} note="Loading who’s in…" />;
  if (!canWrite) return <BillFields {...p} roster={null} myId={myId} currency="INR" names={names} note={`You only view ${p.group.name}`} />;
  if (balances.error || !roster || !balances.data) return <BillFields {...p} roster={null} myId={myId} currency="INR" names={names} note={`Couldn’t load who’s in ${p.group.name}`} />;
  return <BillFields {...p} roster={roster} myId={myId} currency={balances.data.currency} names={names} note={null} />;
}

type Sheet = "group" | "payer" | "method" | null;

function BillFields(p: BillShared & { roster: string[] | null; myId: string | null; currency: string; names: MemberNames; note: string | null }) {
  const { group, roster, myId, currency, names } = p;
  const people = React.useMemo(() => roster ?? [], [roster]);
  const router = useKitchenRouter();
  const addExpense = useAddExpense();
  const [base, setBase] = React.useState<ExpenseForm | null>(null);
  if (roster && base === null) setBase(initialExpenseForm(roster, myId));
  const [sheet, setSheet] = React.useState<Sheet>(null);
  const [busy, setBusy] = React.useState(false);
  const form: ExpenseForm | null = base ? { ...base, amount: p.amount, title: p.title } : null;
  const setForm = (f: (x: ExpenseForm) => ExpenseForm) => setBase((b) => (b ? f(b) : b));
  const preview = React.useMemo(() => (form ? previewExpense(form, people, currency) : null), [form, people, currency]);
  const status = form && preview ? billStatus(form, people, preview.totalMinor, currency) : null;
  const ready = !!preview?.request && !!status?.ok && !busy;
  const prefix = currencyPrefix(currency);

  const save = () => {
    if (!form || !preview?.request || !status?.ok || busy) return;
    setBusy(true);
    const request = preview.request;
    const owed = new Map<string, number>();
    for (const x of preview.people) if (x.inSplit && x.owedMinor !== null) owed.set(x.subjectId, x.owedMinor);
    void addExpense({ orgId: group.id, groupName: group.name, request, owed, order: people, currency, meId: myId, names, title: billToast(request.totalMinor, group.name, currency), description: expenseToast(request, currency) });
    router.push("/money");
  };

  const payerName = form ? (form.severalPayers ? "Several people" : form.payerId ? memberLabel(form.payerId, myId, names) : "Pick who paid") : "You";
  return (
    <>
      <label className="flex items-baseline justify-center gap-1 py-1.5">
        <span aria-hidden="true" className="text-[40px] font-extrabold text-muted-foreground">{prefix}</span>
        <input
          value={p.amount}
          onChange={(e) => p.onAmount(cleanBillAmount(e.target.value))}
          inputMode="decimal"
          placeholder="0"
          aria-label="Amount"
          autoComplete="off"
          className="cv-num w-[220px] border-0 bg-transparent text-[56px] font-extrabold tracking-[-0.03em] text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      <label className="flex h-[50px] items-center gap-2.5 rounded-[16px] bg-card px-3.5">
        <FoodIcon name={billIconFor(p.title)} size={22} tile={32} />
        <input
          value={p.title}
          onChange={(e) => p.onTitle(e.target.value.slice(0, EXPENSE_TITLE_MAX))}
          placeholder="What was it for?"
          aria-label="What was it for"
          autoComplete="off"
          className="min-w-0 flex-1 border-0 bg-transparent text-[16px] font-bold text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div className="rounded-[22px] bg-card px-3.5 py-1">
        <CanvasPickRow label="In" value={groupLine(group.name, people.length || 1)} onClick={() => setSheet("group")} />
        <CanvasPickRow label="Paid by" value={payerName} onClick={form ? () => setSheet("payer") : undefined} />
        <CanvasPickRow
          label="Split"
          tall
          value={methodName(form?.mode ?? "equal")}
          status={status?.text}
          statusTone={status ? (status.ok ? "get" : "owe") : "plain"}
          onClick={form ? () => setSheet("method") : undefined}
        />
      </div>

      {p.note ? <p className="py-4 text-center text-[13px] font-semibold text-muted-foreground">{p.note}</p> : null}

      {form && preview ? (
        <div className="rounded-[22px] bg-card px-3">
          {preview.people.map((x) => {
            const line = personLine(x, { meId: myId, payerId: form.severalPayers ? null : form.payerId, names, currency });
            const on = form.mode !== "equal" || !!form.included[x.subjectId];
            const name = memberLabel(x.subjectId, myId, names);
            return (
              <div key={x.subjectId} className="flex min-h-[62px] items-center gap-3 [&+&]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
                <span className={on ? "" : "opacity-45"}><CanvasFace name={name} size={38} me={x.subjectId === myId} /></span>
                <span className={`min-w-0 flex-1 ${on ? "" : "opacity-45"}`}>
                  <span className="block truncate text-[15px] font-extrabold">{line.name}</span>
                  <span className="cv-num block text-[12px] font-bold text-muted-foreground">{line.share}</span>
                </span>
                {form.mode === "equal" ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={!!form.included[x.subjectId]}
                    aria-label={`${name} is in`}
                    onClick={() => setForm((f) => ({ ...f, included: { ...f.included, [x.subjectId]: !f.included[x.subjectId] } }))}
                    className="cv-press flex h-11 w-11 items-center justify-center"
                  >
                    <span className={`flex h-[26px] w-[26px] items-center justify-center rounded-[9px] transition-colors duration-300 ${form.included[x.subjectId] ? "bg-primary" : "bg-card shadow-[inset_0_0_0_2px_hsl(var(--cp-line))]"}`}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="hsl(var(--primary-foreground))" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6" /></svg>
                    </span>
                  </button>
                ) : form.mode === "shares" ? (
                  <span className="w-[132px] shrink-0">
                    <CanvasStepper label={`shares for ${name}`} value={form.shares[x.subjectId] ?? 0} max={MAX_SHARES} onChange={(n) => setForm((f) => stepShares(f, x.subjectId, n - (f.shares[x.subjectId] ?? 0)))} />
                  </span>
                ) : (
                  <label className="flex h-[42px] w-[100px] shrink-0 items-center gap-0.5 rounded-[13px] bg-background px-2.5">
                    {form.mode === "exact" ? <span aria-hidden="true" className="text-[14px] font-extrabold text-muted-foreground">{prefix}</span> : null}
                    <input
                      value={(form.mode === "exact" ? form.exact : form.percent)[x.subjectId] ?? ""}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9.]/g, "");
                        setForm((f) => (f.mode === "exact" ? { ...f, exact: { ...f.exact, [x.subjectId]: v } } : { ...f, percent: { ...f.percent, [x.subjectId]: v } }));
                      }}
                      inputMode="decimal"
                      aria-label={name}
                      autoComplete="off"
                      className="cv-num w-full border-0 bg-transparent text-right text-[16px] font-extrabold text-foreground outline-none"
                    />
                    {form.mode === "percent" ? <span aria-hidden="true" className="text-[14px] font-extrabold text-muted-foreground">%</span> : null}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      <div data-toast-above="" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 min-[1024px]:sticky min-[1024px]:mt-auto min-[1024px]:w-full min-[1024px]:max-w-none min-[1024px]:px-0 min-[1024px]:pb-6">
        <button
          type="button"
          onClick={save}
          aria-disabled={!ready}
          className={`cv-press cv-num h-[58px] w-full rounded-[20px] text-[17px] font-extrabold text-primary-foreground transition-colors duration-300 ${ready ? "bg-primary" : "bg-muted-foreground/40"}`}
        >
          {preview && status && form ? billSaveLabel(preview, form.mode, status, currency) : "Type the amount"}
        </button>
      </div>

      <CanvasPanel open={sheet === "group"} onClose={() => setSheet(null)} title="Which group?">
        <CanvasChoiceRows
          label="Which group?"
          value={group.slug}
          options={p.groups.map((g) => ({ value: g.slug, label: g.name, leading: <CanvasGlyph>{g.name.charAt(0).toUpperCase()}</CanvasGlyph> }))}
          onChange={(s) => {
            setSheet(null);
            if (s !== group.slug) p.onPick(s);
          }}
        />
      </CanvasPanel>

      {form ? (
        <CanvasPanel open={sheet === "payer"} onClose={() => setSheet(null)} title="Who paid?">
          <CanvasChoiceRows
            label="Who paid?"
            value={form.severalPayers ? "__several" : form.payerId}
            options={[
              ...people.map((id) => ({ value: id, label: memberLabel(id, myId, names), caption: id === myId ? "You paid" : undefined, leading: <CanvasFace name={memberLabel(id, myId, names)} size={42} me={id === myId} /> })),
              ...(people.length > 1 ? [{ value: "__several", label: "Several people", caption: "Each says what they paid", leading: <CanvasGlyph>+</CanvasGlyph> }] : []),
            ]}
            onChange={(v) => {
              if (v === "__several") setForm((f) => ({ ...f, severalPayers: true }));
              else {
                setForm((f) => ({ ...f, severalPayers: false, payerId: v }));
                setSheet(null);
              }
            }}
          />
          {form.severalPayers && preview ? (
            <div className="mt-3 flex flex-col gap-1.5">
              <h3 className={`${CV_HEADING} text-[15px]`}>What each paid</h3>
              {people.map((id) => (
                <label key={id} className="flex min-h-14 items-center gap-3 rounded-[18px] bg-card px-3.5">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{memberLabel(id, myId, names)}</span>
                  <span className="flex h-[42px] w-[110px] items-center gap-0.5 rounded-[13px] bg-background px-2.5">
                    <span aria-hidden="true" className="text-[14px] font-extrabold text-muted-foreground">{prefix}</span>
                    <input
                      value={form.payerAmounts[id] ?? ""}
                      onChange={(e) => { const v = e.target.value.replace(/[^0-9.]/g, ""); setForm((f) => ({ ...f, payerAmounts: { ...f.payerAmounts, [id]: v } })); }}
                      inputMode="decimal"
                      aria-label={`What ${memberLabel(id, myId, names)} paid`}
                      className="cv-num w-full border-0 bg-transparent text-right text-[16px] font-extrabold outline-none"
                    />
                  </span>
                </label>
              ))}
              {preview.paid ? <p className={`cv-num text-[13px] font-bold ${preview.paid.ok ? "text-[hsl(var(--cp-owed))]" : "text-[hsl(var(--cp-owe))]"}`}>{preview.paid.text}</p> : null}
            </div>
          ) : null}
        </CanvasPanel>
      ) : null}

      {form ? (
        <CanvasPanel open={sheet === "method"} onClose={() => setSheet(null)} title="How to split">
          <CanvasChoiceRows<SplitMode | "use">
            label="How to split"
            value={form.mode}
            options={SPLIT_WAYS.map((w) => ({ value: w.id, label: w.label, caption: w.sub, leading: <CanvasGlyph>{w.glyph}</CanvasGlyph> }))}
            onChange={(m) => {
              setSheet(null);
              // By use is the shopping run: what was bought goes into the pantry, each pays as they use it.
              if (m === "use") router.push(BOUGHT_HREF);
              else setForm((f) => ({ ...f, mode: m }));
            }}
          />
        </CanvasPanel>
      ) : null}
    </>
  );
}
