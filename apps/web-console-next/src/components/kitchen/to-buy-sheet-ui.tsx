"use client";

import * as React from "react";
import Link from "./link";
import { CanvasPanel } from "@/components/canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { useProfile } from "./data";
import { useMemberNames, useMyRoles } from "./people-data";
import { useStaples } from "./kitchen-staples-data";
import { SHOPPING_LIST_HREF, pantryName, stapleKey } from "./kitchen-staples";
import { useItemHistory } from "./from-before-data";
import { useFoods } from "./recipes-data";
import { localIsoDay } from "./item-form";
import { LIST_RUN_HREF, addedToast, gotKey, listedNames, needGroups, needSuggestions, toggleGot, type ListPantry, type NeedSuggestion } from "./shopping-list";
import { useGot, useNeedActions } from "./shopping-list-data";
import { shopButton, toBuyRows } from "./kitchen-sheets";

/**
 * To buy (cookpool-canvas CV-6, exactly the Main board's To buy sheet):
 * Kitchen's basket opens it as the kitchen sheet. Each line on its food
 * tile, "amount · why", with one tick for got it (kept on this device, as
 * the list page keeps it); "Got 2 · add prices" opens Groceries/Bought with
 * the ticked lines. Add what we need… stays on top (the list page's), and
 * the full list keeps each line's amount and Take off the list.
 */
export function ToBuySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const staples = useStaples();
  const { roles } = useMyRoles();
  const actions = useNeedActions();
  const [got, setGot] = useGot();
  const [q, setQ] = React.useState("");
  const deferred = React.useDeferredValue(q.trim());
  const history = useItemHistory(deferred, open && deferred.length > 0);
  const foods = useFoods(deferred);
  const [today] = React.useState(() => localIsoDay(new Date()));

  const canEdit = React.useCallback(
    (p: { owner: { kind: "personal" } | { kind: "group"; orgId: string } }) => p.owner.kind === "personal" || roles.get(p.owner.orgId) !== "viewer",
    [roles],
  );
  const groups = needGroups(staples.data, { meId, names, got, canEdit });
  const rows = toBuyRows(groups);
  const writable: ListPantry[] = (staples.data?.pantries ?? []).filter(canEdit).map((p) => ({ key: stapleKey(p.owner), pantry: p, label: pantryName(p.owner) }));
  const suggestions = q.trim()
    ? needSuggestions(q, { history: history.data ?? [], foods: foods.data ?? [], pantries: writable, listed: listedNames(staples.data), today })
    : [];
  const shopping = rows.some((r) => r.got);
  const button = shopButton(rows.filter((r) => r.got).length);

  const add = (s: NeedSuggestion) => {
    const p = writable.find((x) => x.key === s.pantryKey);
    if (!p) return;
    setQ("");
    const key = gotKey(p.key, "hand", s.name);
    if (shopping) setGot((g) => (g.includes(key) ? g : toggleGot(g, key)));
    void actions.add(p.pantry, { name: s.name, qtyMilli: s.qtyMilli, unit: s.unit }, addedToast(s.name, p.label, shopping));
  };

  return (
    <CanvasPanel open={open} onClose={onClose} title="To buy">
      <div className="flex flex-col gap-2">
        {writable.length > 0 ? (
          <label className="flex h-[52px] items-center gap-2.5 rounded-[18px] bg-card pl-4 pr-2 focus-within:ring-2 focus-within:ring-ring">
            <span aria-hidden="true" className="text-xl font-extrabold text-primary">+</span>
            <input
              type="text"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={60}
              value={q}
              placeholder="Add what we need…"
              aria-label="Add what we need to the list"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && suggestions[0]) {
                  e.preventDefault();
                  add(suggestions[0]);
                }
              }}
              className="min-w-0 flex-1 border-0 bg-transparent text-base font-semibold outline-none placeholder:text-muted-foreground"
            />
          </label>
        ) : null}
        {suggestions.length > 0 ? (
          <ul aria-label="Suggestions" className="flex flex-col gap-1.5">
            {suggestions.map((s) => (
              <li key={s.key}>
                <button type="button" aria-label={s.label} onClick={() => add(s)} className="cv-press flex w-full items-center gap-3 rounded-[18px] bg-card px-3 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-extrabold">{s.key.startsWith("n:") ? `“${s.name}”` : s.name}</span>
                    <span className="block truncate text-xs font-semibold text-muted-foreground">{s.fact}</span>
                  </span>
                  <span aria-hidden="true" className="flex h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-cp-accent-tint text-lg font-extrabold text-primary">+</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {rows.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={r.got}
            disabled={!r.canTick}
            onClick={() => setGot((x) => toggleGot(x, r.key))}
            className="cv-press flex items-center gap-3 rounded-[20px] bg-card px-3 py-2.5 text-left transition-opacity duration-[350ms]"
            style={{ opacity: r.got ? 0.55 : 1 }}
          >
            <FoodIcon name={foodIconFor(r.name)} size={28} tile={44} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[15px] font-extrabold ${r.got ? "line-through" : ""}`}>{r.name}</span>
              <span className="cv-num block truncate text-xs font-semibold text-muted-foreground">{r.line}</span>
            </span>
            <span aria-hidden="true" className={`flex h-[30px] w-[30px] items-center justify-center rounded-[10px] transition-colors duration-300 ${r.got ? "bg-cp-accent-text text-primary-foreground" : "bg-background text-muted-foreground"}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4L19 6" /></svg>
            </span>
          </button>
        ))}
        {staples.data && rows.length === 0 ? <p className="p-4 text-center text-sm font-semibold text-muted-foreground">Nothing on the list</p> : null}

        {button.ready ? (
          <Link href={LIST_RUN_HREF} className="cv-press mt-1.5 flex h-[54px] items-center justify-center rounded-[18px] bg-primary text-base font-extrabold text-primary-foreground">
            {button.label}
          </Link>
        ) : (
          <button type="button" disabled className="mt-1.5 h-[54px] rounded-[18px] bg-muted text-base font-extrabold text-muted-foreground">
            {button.label}
          </button>
        )}
        {rows.length > 0 ? (
          <Link href={SHOPPING_LIST_HREF} className="self-center p-2 text-[13px] font-bold text-muted-foreground">
            Amounts and the full list
          </Link>
        ) : null}
      </div>
    </CanvasPanel>
  );
}
