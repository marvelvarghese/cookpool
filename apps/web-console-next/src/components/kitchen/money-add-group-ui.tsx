"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { PublicOrganization } from "@saas/contracts/membership";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { qk } from "@/lib/query";
import { useSession } from "@/lib/session";
import { recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { GROUP_CURRENCIES, GROUP_NAME_MAX, WASTE_RULES, validateGroupName } from "./groups";
import { CV_LABEL, CV_LINE, CanvasButton, CanvasPanel, CanvasRadioRows, cvRowButton } from "../canvas/kit";
import { useProfile } from "./data";
import { EMPTY_ADD_GROUP, createGroup, currencyChoice, currencyLabel, peopleNote, wasteChoice, type AddGroupForm } from "./money-add-group";
import { createGroupPlan, currencyChoices, type StartFromSpliteco } from "./money-start-from-spliteco";
import {
  SplitecoGroupPicker,
  StartFromSplitecoRow,
  recordAddedFromSpliteco,
  usePickSplitecoGroup,
  useSplitecoGroupsForPicker,
} from "./money-start-from-spliteco-ui";

function slugSuffix(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/**
 * Add group from Money (MY-9): a sheet with Name, Currency, When food goes
 * to waste, People and Create group. On the canvas kit since cookpool-canvas
 * CV-17: the Main board's tall kitchen sheet (CanvasPanel), You's caps labels,
 * Money's radio rows and the one main button. `startFromSlot` is where MY-10's
 * "Start from Spliteco" row goes: it renders above Name, nothing else moves.
 */
export function AddGroupSheet({
  open,
  onClose,
  startFromSlot,
  initial,
  startFromSpliteco = false,
}: {
  open: boolean;
  onClose: () => void;
  /** Rendered above Name: MY-10's "Start from Spliteco" row. */
  startFromSlot?: React.ReactNode;
  /** Pre-filled choices (MY-10 fills the name and currency from a Spliteco group). */
  initial?: Partial<AddGroupForm>;
  /** MY-10: show the Start from Spliteco row above Name (in the slot). */
  startFromSpliteco?: boolean;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { client } = useSession();
  const { toast } = useToast();
  const [form, setForm] = React.useState<AddGroupForm>({ ...EMPTY_ADD_GROUP, ...initial });
  const [showErrors, setShowErrors] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const nameError = validateGroupName(form.name);
  const profile = useProfile();
  const [from, setFrom] = React.useState<StartFromSpliteco | null>(null);
  const [picking, setPicking] = React.useState(false);
  const [pickError, setPickError] = React.useState<string | null>(null);
  const [pickBusy, setPickBusy] = React.useState(false);
  const picker = useSplitecoGroupsForPicker(startFromSpliteco && picking);
  const pickGroup = usePickSplitecoGroup(profile.data?.id ?? null);
  const currencies = currencyChoices(GROUP_CURRENCIES, from?.currencies ?? []);
  const extraCurrencies = from?.currencies ?? [];

  const onPick = async (group: Parameters<typeof pickGroup>[0]) => {
    setPickError(null);
    setPickBusy(true);
    try {
      const picked = await pickGroup(group);
      setFrom(picked);
      // The name fills but stays editable; changing it never touches the Spliteco group.
      setForm((f) => ({ ...f, name: picked.name, currency: picked.currency }));
      setPicking(false);
    } catch {
      setPickError("Couldn't open that group. Try again.");
    } finally {
      setPickBusy(false);
    }
  };

  const close = () => {
    if (!busy) onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setServerError(null);
    if (nameError) return;
    setBusy(true);
    const out = await createGroup(
      {
        createOrganization: (body) => wrap(() => client.organizations.create(body, { idempotencyKey: crypto.randomUUID() })),
        addMembers: (orgId, body) => wrap(() => client.memberships.addMembers(orgId, body, { idempotencyKey: crypto.randomUUID() })),
        saveSettings: (orgId, body) => wrap(() => client.kitchen.updateSettings(orgId, body, { idempotencyKey: crypto.randomUUID() })),
      },
      form,
      slugSuffix(),
      {
        extraCurrencies,
        bring: from
          ? { sourceGroupId: from.fromGroupId, subjectIds: createGroupPlan({ name: form.name, currency: form.currency, wastePolicy: form.waste, from }).bringSubjectIds }
          : null,
      },
    );
    if (!out.ok) {
      setBusy(false);
      setServerError(out.message);
      return;
    }
    const { org } = out;
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => (old ? [...old, org] : [org]));
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: ["money"] });
    if (out.settings) {
      qc.setQueryData(qk.kitchenSettings(org.id), out.settings);
      toast({ kind: "success", title: `${org.name} is ready` });
    } else {
      toast({ kind: "warning", title: `${org.name} created, but its rules weren't saved`, description: out.settingsError ?? undefined });
    }
    if (from) recordAddedFromSpliteco(from.fromGroupId);
    const note = peopleNote(out.people, new Map(from?.people.map((p) => [p.subjectId, p.name]) ?? []));
    if (note) toast({ kind: "warning", title: note });
    recordRecentGroup(org.slug);
    setBusy(false);
    router.replace(`/groups/${org.slug}`);
  };

  return (
    <CanvasPanel open={open} onClose={close} title={picking ? "Spliteco groups" : "Add group"} height="86%">
      {picking ? (
        <>
          {pickError ? <p role="alert" className="mb-3 text-[13px] font-semibold text-[hsl(var(--cp-owe))]">{pickError}</p> : null}
          <SplitecoGroupPicker
            groups={picker.groups}
            recent={picker.recent}
            addedIds={picker.addedIds}
            loading={picker.loading || pickBusy}
            error={picker.error}
            onRetry={() => void picker.refetch()}
            onPick={(g) => void onPick(g)}
            onClose={() => setPicking(false)}
          />
        </>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {startFromSlot || startFromSpliteco ? (
            <div data-slot="start-from">
              {startFromSlot}
              {startFromSpliteco ? (
                <StartFromSplitecoRow picked={from ? { name: from.name, people: from.people.length } : null} onOpen={() => setPicking(true)} />
              ) : null}
            </div>
          ) : null}

          <Field label="Name" labelId="add-group-name-label">
            <input
              id="add-group-name"
              aria-labelledby="add-group-name-label"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Flat 4B"
              maxLength={GROUP_NAME_MAX}
              autoComplete="off"
              aria-invalid={showErrors && !!nameError}
              aria-describedby={showErrors && nameError ? "add-group-name-error" : undefined}
              className={cn(INPUT, "placeholder:text-muted-foreground")}
            />
            {showErrors && nameError ? (
              <p id="add-group-name-error" className="px-1 text-[13px] font-semibold text-[hsl(var(--cp-owe))]">{nameError}</p>
            ) : null}
          </Field>

          <Field label="Currency">
            <label className={cn(INPUT, "relative flex cursor-pointer items-center has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring")}>
              <span className="flex-1">{currencies.find((c) => c.code === form.currency)?.label ?? currencyLabel(form.currency)}</span>
              {CHEVRON_DOWN}
              <select
                aria-label="Currency"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: currencyChoice(e.target.value, extraCurrencies) })}
                className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </label>
          </Field>

          <Field label="When food goes to waste">
            <div className="rounded-[22px] bg-card px-2 py-1">
              <CanvasRadioRows
                label="When food goes to waste"
                value={form.waste}
                onChange={(id) => setForm({ ...form, waste: wasteChoice(id) })}
                options={WASTE_RULES.map((rule) => ({ value: rule.id, label: rule.label, caption: rule.hint }))}
              />
            </div>
          </Field>

          <Field label="People">
            <div className="rounded-[22px] bg-card px-3.5 py-0.5">
              {from ? (
                <div data-people-note="" className={cn(CV_LINE, "min-h-[58px] text-[15px] font-extrabold")}>
                  {from.people.length === 1 ? "1 person comes along" : `${from.people.length} people come along`}
                </div>
              ) : (
                <div className={cn(CV_LINE, "min-h-[58px]")}>
                  <span className="flex-1 text-[15px] font-extrabold">Share join link</span>
                  {/* The link exists once the group does: it is on the group's Invite. */}
                  <button type="button" disabled data-action="copy-join-link" className={cn(cvRowButton(false), "opacity-50")}>
                    Copy
                  </button>
                </div>
              )}
            </div>
          </Field>

          {serverError ? (
            <p role="alert" className="text-[14px] font-semibold text-[hsl(var(--cp-owe))]">{serverError}</p>
          ) : null}

          <CanvasButton type="submit" disabled={busy} aria-busy={busy || undefined} className="w-full">
            {from ? "Add to Cookpool" : "Create group"}
          </CanvasButton>
        </form>
      )}
    </CanvasPanel>
  );
}

const INPUT = "h-[54px] w-full rounded-[18px] bg-card px-4 text-[16px] font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const CHEVRON_DOWN = (
  <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="shrink-0 text-muted-foreground">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/** A field's 12/800 muted label (You's caps label) over its control. */
function Field({ label, labelId, children }: { label: string; labelId?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 id={labelId} className={cn(CV_LABEL, "uppercase")}>{label}</h3>
      {children}
    </section>
  );
}

/** The Add group route: the sheet over Money; closing goes back to Money. */
export function MoneyAddGroup() {
  const router = useRouter();
  return <AddGroupSheet open startFromSpliteco onClose={() => router.replace("/money")} />;
}
