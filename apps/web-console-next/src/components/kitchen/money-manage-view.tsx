"use client";

import * as React from "react";
import type { KitchenSettings, WastePolicy } from "@saas/contracts/kitchen";
import type { SplitecoGroupResponse } from "@saas/contracts/spliteco";
import { signedShort } from "@saas/spliteco-ui/money-tab";
import { cn } from "@/lib/cn";
import { CV_LINE, CanvasButton, CanvasFace, CanvasGroupCard, CanvasPushedHeader, CanvasRadioRows, CanvasSheet, CanvasSwitchRow, cvRowButton } from "../canvas/kit";
import { GROUP_CURRENCIES, WASTE_RULES } from "./groups";
import { WASTE_ROW_WORDS, isKitchenGroup, managePeople, manageRights, type ManagePerson, type ManageRights } from "./money-manage";

/**
 * Manage group (money-native MY-11; on the canvas kit since cookpool-canvas
 * CV-17 — the boards draw no Manage, so the nearest: the Inbox board's pushed
 * header and You's grouped cards with their switch and menu rows). Reached
 * from Money's grown group for a group made in Spliteco (a Cookpool group
 * opens its group page, CV-12).
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const ROW = cn(CV_LINE, "min-h-[58px]");
const LABEL = "min-w-0 flex-1 truncate text-[15px] font-extrabold";
const VALUE = "cv-num shrink-0 text-[13px] font-bold text-muted-foreground";
const CHEVRON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted-foreground">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** Everything the page shows and every change it can make; the container fills it from the API. */
export interface ManageGroupViewProps {
  detail: SplitecoGroupResponse;
  meId: string | null;
  /** Null while it is unread, or when this person may not see it. */
  settings: KitchenSettings | null;
  joinLink: string | null;
  rights?: ManageRights;
  /** A pushed page's Back; none in the drawer, which has its own title and close. */
  onBack?: () => void;
  onSimplify: (on: boolean) => void;
  onCurrency: (code: string) => void;
  onWaste: (rule: WastePolicy) => void;
  onCopyLink: () => void;
  onLeave: () => void;
  /** A warning to show under Currency (the change rule). */
  currencyWarning?: string | null;
  /** The food-rule sheet is open. */
  wasteOpen?: boolean;
  onWasteOpen?: (open: boolean) => void;
}

/** The page: the pushed header, PEOPLE, GROUP, and Leave group. */
export function ManageGroupView(props: ManageGroupViewProps) {
  const { detail, meId, settings, joinLink, onBack, onSimplify, onCurrency, onCopyLink, onLeave } = props;
  const rights = props.rights ?? manageRights(detail);
  const kitchen = isKitchenGroup(detail.group);
  const currency = settings?.currency ?? detail.group.currency;
  const people = managePeople(detail, meId);
  const simplify = detail.settings.simplifyDebts;

  return (
    <div data-page="manage" className="mx-auto flex w-full max-w-[480px] flex-col gap-4 pb-6">
      <div>
        {onBack ? <CanvasPushedHeader onBack={onBack} title={detail.group.name} /> : null}
        {kitchen ? <p data-linked="kitchen" className="ml-14 text-[12px] font-semibold text-muted-foreground">Linked to Kitchen</p> : null}
      </div>

      <CanvasGroupCard title="People">
        {people.map((p) => (
          <PersonRow key={p.subjectId} person={p} currency={detail.group.currency} />
        ))}
        {rights.rules && joinLink ? (
          <button type="button" data-action="add-person" onClick={onCopyLink} className={cn("cv-press", ROW, FOCUS, "text-primary")}>
            <span aria-hidden="true" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-background">
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span className={LABEL}>Add person</span>
          </button>
        ) : null}
      </CanvasGroupCard>

      <CanvasGroupCard title="Group">
        <CanvasSwitchRow label="Simplify debts" checked={simplify} disabled={!rights.simplify} onChange={onSimplify} />
        <div data-row="split" className={ROW}>
          <span className={LABEL}>Split by default</span>
          <span className={VALUE}>Equal</span>
        </div>
        {kitchen && settings ? (
          rights.rules ? (
            <button type="button" data-row="waste" onClick={() => props.onWasteOpen?.(true)} className={cn("cv-press", ROW, FOCUS)}>
              <span className={LABEL}>Food that goes off</span>
              <span className={VALUE}>{WASTE_ROW_WORDS[settings.wastePolicy]}</span>
              {CHEVRON}
            </button>
          ) : (
            <div data-row="waste" className={ROW}>
              <span className={LABEL}>Food that goes off</span>
              <span className={VALUE}>{WASTE_ROW_WORDS[settings.wastePolicy]}</span>
            </div>
          )
        ) : null}
        <label data-row="currency" className={cn(ROW, "relative has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring")}>
          <span className={LABEL}>Currency</span>
          {rights.rules && settings ? (
            <>
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => onCurrency(e.target.value)}
                className="cv-num cursor-pointer appearance-none bg-transparent px-1 text-right text-[13px] font-bold text-muted-foreground outline-none"
              >
                {withCurrency(currency).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
              {CHEVRON}
            </>
          ) : (
            <span className={VALUE}>{currency}</span>
          )}
        </label>
        {props.currencyWarning ? (
          <p role="alert" data-currency-warning="" className="py-3 text-[13px] font-semibold text-[hsl(var(--cp-owe))]">
            {props.currencyWarning}
          </p>
        ) : null}
        {rights.rules && joinLink ? (
          <div data-row="join-link" className={ROW}>
            <span className={LABEL}>Join link</span>
            <button type="button" onClick={onCopyLink} className={cn(cvRowButton(false), "min-h-11")}>
              Copy
            </button>
          </div>
        ) : null}
      </CanvasGroupCard>

      <div className="rounded-[22px] bg-card px-3.5 py-0.5">
        <button type="button" data-action="leave" onClick={onLeave} className={cn("cv-press", ROW, FOCUS, "text-[15px] font-extrabold text-[hsl(var(--cp-owe))]")}>
          Leave group
        </button>
      </div>

      {settings ? <WasteSheet open={!!props.wasteOpen} current={settings.wastePolicy} onClose={() => props.onWasteOpen?.(false)} onSave={props.onWaste} /> : null}
    </div>
  );
}

/** The listed currencies, plus the group's own when it is not one of them. */
function withCurrency(code: string) {
  return GROUP_CURRENCIES.some((c) => c.code === code) ? GROUP_CURRENCIES : [{ code, label: code }, ...GROUP_CURRENCIES];
}

function PersonRow({ person, currency }: { person: ManagePerson; currency: string }) {
  const tone = person.balanceMinor > 0 ? "text-[hsl(var(--cp-owed))]" : person.balanceMinor < 0 ? "text-[hsl(var(--cp-owe))]" : "text-muted-foreground";
  return (
    <div data-person={person.subjectId} className={ROW}>
      <CanvasFace name={person.name} size={40} me={person.you} />
      <span className={LABEL}>
        {person.name} {person.you ? <span className="text-[12px] font-semibold text-muted-foreground">you</span> : null}
      </span>
      <span data-balance="" className={cn("cv-num shrink-0 text-[14px] font-extrabold", tone)}>
        {person.balanceMinor === 0 ? "Settled" : signedShort(person.balanceMinor, currency)}
      </span>
    </div>
  );
}

/** Food that goes off: the canvas sheet with the two rules and Save. */
export function WasteSheet({ open = true, current, onClose, onSave }: { open?: boolean; current: WastePolicy; onClose: () => void; onSave: (rule: WastePolicy) => void }) {
  const [rule, setRule] = React.useState<WastePolicy>(current);
  React.useEffect(() => {
    if (open) setRule(current);
  }, [open, current]);
  return (
    <CanvasSheet open={open} onClose={onClose} title="Food that goes off">
      <div data-sheet="waste" className="flex flex-col gap-4">
        <CanvasRadioRows label="Food that goes off" value={rule} onChange={setRule} options={WASTE_RULES.map((r) => ({ value: r.id, label: r.label, caption: r.hint }))} />
        <CanvasButton data-action="save-waste" onClick={() => onSave(rule)} className="w-full">
          Save
        </CanvasButton>
      </div>
    </CanvasSheet>
  );
}
