"use client";

import * as React from "react";
import Link from "./link";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "./data";
import { CV_ADD_FIELD, CV_ADD_FIELD_INPUT, CV_HEADING, CV_ROW_SUB, CV_ROW_TITLE, CanvasFoodTile, cvRowButton } from "../canvas/kit";
import { foodIconFor } from "./food-icons";
import { useBack } from "./back-ui";
import { KsPushedScreen, ksButtonClass } from "@/components/ks";
import { useMemberNames, useMyRoles } from "./people-data";
import { useStaples } from "./kitchen-staples-data";
import { pantryName, stapleKey } from "./kitchen-staples";
import { useItemHistory } from "./from-before-data";
import { useFoods } from "./recipes-data";
import { localIsoDay } from "./item-form";
import { TickRow } from "./tick-row-ui";
import { TICK_EMPTY, type TickState } from "./tick-row";
import {
  LIST_RUN_HREF,
  addedToast,
  amountText,
  boxChange,
  doneBar,
  gotKey,
  gotLabel,
  listBox,
  listedNames,
  needCountText,
  needGroups,
  needSuggestions,
  toggleGot,
  type ListPantry,
  type NeedGroup,
  type NeedRow,
  type NeedSuggestion,
} from "./shopping-list";
import { useGot, useNeedActions } from "./shopping-list-data";

/**
 * The shopping list, `/pantry/list` (cookpool-revamp RV-22, the board
 * RvShopping; on the canvas kit since cookpool-canvas CV-17, in the Main
 * board's BOUGHT look: the round Back, the white Add field, rows cards and
 * the button held at the foot): "Shopping list · 5", then **Add what we need…** — names bought
 * before and foods as you type, a new name to Mine or each group — then
 * each pantry's list: its Always have running low or out (the tag and its
 * dot) and what people added (who), each with the amount box (TickRow's, the
 * saved amount in grey, saved on the line when changed) and one tick for
 * got it, kept on this device. **Done shopping · 3 items** opens the run
 * with the ticked rows. A pushed screen: no tab bar. Pure parts in
 * shopping-list.ts.
 */
export function ShoppingListPage() {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const staples = useStaples();
  const { roles } = useMyRoles();
  const close = useBack();
  const actions = useNeedActions();
  const [got, setGot] = useGot();
  const [boxes, setBoxes] = React.useState<Readonly<Record<string, TickState>>>({});
  const [q, setQ] = React.useState("");
  const deferred = React.useDeferredValue(q.trim());
  const history = useItemHistory(deferred, deferred.length > 0);
  const foods = useFoods(deferred);
  const [today] = React.useState(() => localIsoDay(new Date()));

  const canEdit = React.useCallback(
    (p: { owner: { kind: "personal" } | { kind: "group"; orgId: string } }) => p.owner.kind === "personal" || roles.get(p.owner.orgId) !== "viewer",
    [roles],
  );
  const groups = needGroups(staples.data, { meId, names, got, canEdit });
  const writable: ListPantry[] = (staples.data?.pantries ?? []).filter(canEdit).map((p) => ({ key: stapleKey(p.owner), pantry: p, label: pantryName(p.owner) }));
  const suggestions = needSuggestions(q, {
    history: history.data ?? [],
    foods: foods.data ?? [],
    pantries: writable,
    listed: listedNames(staples.data),
    today,
  });
  const rows = groups.flatMap((g) => g.rows);
  // Mid-shop (something already got), what is added counts as got too.
  const shopping = rows.some((r) => r.got);
  const bar = doneBar(rows.map((r) => ({ name: r.name, amount: listBox(r, boxes[r.key] ?? TICK_EMPTY).words, got: r.got })));

  const add = (s: NeedSuggestion) => {
    const p = writable.find((x) => x.key === s.pantryKey);
    if (!p) return;
    setQ("");
    const key = gotKey(p.key, "hand", s.name);
    if (shopping) setGot((g) => (g.includes(key) ? g : toggleGot(g, key)));
    void actions.add(p.pantry, { name: s.name, qtyMilli: s.qtyMilli, unit: s.unit }, addedToast(s.name, p.label, shopping));
  };

  return (
    <KsPushedScreen
      onBack={close}
      title={<>Shopping list <span className="text-slate-400 ks-dark:text-slate-500">{needCountText(groups)}</span></>}
      footer={
        bar && !q.trim() ? (
          <div data-toast-above="" className="flex flex-col gap-2">
            <p className={cn("truncate text-center text-slate-500 ks-dark:text-slate-400", CV_ROW_SUB)}>{bar.sub}</p>
            <Link href={LIST_RUN_HREF} className={ksButtonClass("emerald", "w-full py-3.5 text-sm")}>
              {bar.title}
            </Link>
          </div>
        ) : undefined
      }
    >
    <div data-cv="shopping-list" className="mx-auto flex w-full max-w-[480px] flex-col gap-3.5">

      {writable.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className={CV_ADD_FIELD}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted-foreground"><path d="M12 5v14M5 12h14" /></svg>
            <label htmlFor="list-add" className="sr-only">
              Add what we need to the list
            </label>
            <input
              id="list-add"
              type="text"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={60}
              value={q}
              placeholder="Add what we need…"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && suggestions[0]) {
                  e.preventDefault();
                  add(suggestions[0]);
                }
                if (e.key === "Escape") setQ("");
              }}
              className={CV_ADD_FIELD_INPUT}
            />
            {q.trim() ? (
              <button type="button" aria-label="Clear" onClick={() => setQ("")} className="cv-press -mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            ) : null}
          </div>
          {q.trim() && suggestions.length > 0 ? (
            <ul aria-label="Suggestions" data-cv="rows-card" className="-mt-0.5 rounded-[20px] bg-card px-3 py-1">
              {suggestions.map((s) => (
                <li key={s.key}>
                  <button type="button" aria-label={s.label} onClick={() => add(s)} className="cv-press flex h-14 w-full items-center gap-3 text-left">
                    <CanvasFoodTile name={foodIconFor(s.name)} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate font-extrabold", "text-[15px]")}>{s.key.startsWith("n:") ? `“${s.name}”` : s.name}</span>
                      <span className={cn("cv-num block truncate text-muted-foreground", CV_ROW_SUB)}>{s.fact}</span>
                    </span>
                    <span aria-hidden className="text-[20px] font-bold text-primary">+</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {staples.loading && !staples.data ? (
        <div className="space-y-3" aria-hidden>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-[136px] w-full rounded-[22px]" />
        </div>
      ) : staples.error && !staples.data ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 ks-dark:border-white/10 ks-dark:bg-[#121821]">
          <p className={cn(CV_ROW_SUB, "text-muted-foreground")}>Couldn&apos;t load the list. {staples.error.message}</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 ks-dark:border-white/10 ks-dark:bg-[#121821]">
          <p className={cn(CV_ROW_TITLE, "text-muted-foreground")}>Nothing on the list</p>
        </div>
      ) : (
        groups.map((g) => (
          <NeedSection
            key={g.key}
            group={g}
            boxes={boxes}
            onBox={(key, s) => setBoxes((b) => ({ ...b, [key]: s }))}
            onTick={(r) => setGot((x) => toggleGot(x, r.key))}
            onSave={(r, box) => {
              const change = boxChange(r, listBox(r, box));
              if (change) void actions.setAmount(g.pantry, r, change);
            }}
            onRemove={(r) => {
              const item = g.pantry.items.find((i) => i.id === r.id);
              if (item) void actions.remove(g.pantry, item);
            }}
          />
        ))
      )}

    </div>
    </KsPushedScreen>
  );
}

function NeedSection({
  group,
  boxes,
  onBox,
  onTick,
  onSave,
  onRemove,
}: {
  group: NeedGroup;
  boxes: Readonly<Record<string, TickState>>;
  onBox: (key: string, state: TickState) => void;
  onTick: (row: NeedRow) => void;
  onSave: (row: NeedRow, state: TickState) => void;
  onRemove: (row: NeedRow) => void;
}) {
  return (
    <section aria-label={`${group.title} shopping list`} className="flex flex-col gap-2">
      <div className="mx-1 flex items-baseline justify-between gap-2">
        <h2 className={CV_HEADING}>
          {group.title} {group.sub ? <span className="text-muted-foreground">{group.sub}</span> : null}
        </h2>
        <span className={cn("text-muted-foreground", CV_ROW_SUB)}>{group.done}</span>
      </div>
      <div data-cv="rows-card" className="overflow-hidden rounded-[22px] bg-card [&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
        {group.rows.map((r) => {
          const state = boxes[r.key] ?? TICK_EMPTY;
          const box = listBox(r, state);
          return (
            <TickRow
              key={r.key}
              id={r.id}
              name={r.name}
              meta={null}
              amount={group.canEdit ? box : null}
              fixed={group.canEdit ? null : (amountText(r.qtyMilli, r.unit) ?? box.words)}
              end={group.canEdit ? undefined : <span />}
              state={state}
              onState={(s) => onBox(r.key, s)}
              onUnit={(unitId) => onSave(r, { typed: "", unit: unitId })}
              onAmountBlur={() => onSave(r, state)}
              done={null}
              picked={r.got}
              onTick={() => onTick(r)}
              tickLabel={gotLabel}
              listColumns
              // KC-8 (the canvas's Shopping): the measure opens the Measure drawer, Take off the list at its foot.
              drawer={{ add: null }}
              chipsEnd={
                r.source === "hand" ? (
                  <button
                    type="button"
                    onClick={() => onRemove(r)}
                    className={cvRowButton(false)}
                  >
                    Take off the list
                  </button>
                ) : null
              }
            >
              <span className={cn("flex min-w-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground", CV_ROW_SUB)}>
                {r.always ? <span className="shrink-0 rounded-[8px] bg-cp-accent-tint px-[7px] py-px text-[11px] font-extrabold text-cp-accent-text">Always have</span> : null}
                {r.dot ? <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", r.dot === "out" ? "bg-cp-expired" : "bg-cp-soon")} /> : null}
                <span className="truncate">{r.fact}</span>
              </span>
            </TickRow>
          );
        })}
      </div>
    </section>
  );
}
