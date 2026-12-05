"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, PackagePlus } from "lucide-react";
import type { KitchenDish } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useProfile } from "@/components/kitchen/data";
import { useMyDishes } from "@/components/kitchen/cooks-data";
import { useMembersOf } from "@/components/kitchen/pantry-data";
import { putDish, refreshMoney, useDishWrites } from "@/components/kitchen/dish-data";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { formatINR } from "./format";
import { ksToast } from "./toast";
import { KsSheet, KsSheetHeader } from "./sheet";
import { KsAvatar, KsBadge, KsButton, KsGlassCard, KsSegmented, KsStepper, ksStagger } from "./ui";
import { useActiveKitchen } from "./cook-data";
import {
  COOKED_SHEET,
  FINALIZE_SHEET,
  SPLIT_MODES,
  computeDishShares,
  cookedInKitchen,
  dishMeta,
  dishServings,
  draftFromDish,
  finalizedToastText,
  isInPantry,
  isSplit,
  leftLabel,
  modeRequest,
  postAction,
  setDishSplitMode,
  stepDishServing,
  toggleDishSplitMember,
  updateDishCustomInput,
  type FinalizeDraft,
} from "./cooked";

/**
 * The Cooked Dishes drawer and the Finalize sheet (cookpool-shared-kitchen KS-7;
 * prototype `openCookedDrawer`, `openFinalizeDishModal`; parity-inventory §3.7,
 * §3.8). Mounted on /cook beside KS-10's settings sheet; reacts only to
 * `?sheet=cooked` and `?sheet=finalize&dish=dsh_…`.
 *
 * Post to Pantry opens a draft dish for the kitchen to claim (its servings are
 * there for everyone; what is unclaimed at finalize is the cook's leftovers).
 * Save Draft stores the shares on the dish; Finalize & Split stores them and
 * closes the dish's run, which posts ONE itemized SplitEco expense after the
 * undo window (SX-6); Update Split corrects a finalized dish.
 */

/** Dishes sent to SplitEco from this sheet this session (their run is closed; the dish reads finalized once it posts). */
const sentThisSession = new Set<string>();

export function KsCookedSheets() {
  const params = useSearchParams();
  const sheet = params?.get("sheet") ?? null;
  const dishId = params?.get("dish") ?? null;
  const router = useKitchenRouter();
  const close = React.useCallback(() => router.push("/cook"), [router]);
  const toDrawer = React.useCallback(() => router.push(`/cook?sheet=${COOKED_SHEET}`), [router]);
  const toFinalize = React.useCallback((id: string) => router.push(`/cook?sheet=${FINALIZE_SHEET}&dish=${encodeURIComponent(id)}`), [router]);
  const drawerOpen = sheet === COOKED_SHEET;
  const finalizeOpen = sheet === FINALIZE_SHEET && !!dishId;
  if (!drawerOpen && !finalizeOpen) return null;
  return (
    <>
      <KsSheet open={drawerOpen} onClose={close} label="Cooked Dishes">
        {drawerOpen ? <CookedDrawer onClose={close} onFinalize={toFinalize} /> : null}
      </KsSheet>
      <KsSheet open={finalizeOpen} onClose={close} label="Finalize split">
        {finalizeOpen ? <FinalizeSheet dishId={dishId!} onClose={close} onBack={toDrawer} /> : null}
      </KsSheet>
    </>
  );
}

// ── The drawer ────────────────────────────────────────────────────

function CookedDrawer({ onClose, onFinalize }: { onClose: () => void; onFinalize: (id: string) => void }) {
  const kitchen = useActiveKitchen();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const mine = useMyDishes(30);
  const dishes = kitchen ? cookedInKitchen(mine.dishes, kitchen.key, meId) : [];
  const post = usePostDish();

  const onPost = async (dish: KitchenDish) => {
    const action = postAction(dish);
    if (action === "already") return ksToast("Already posted to pantry");
    if (action === "personal") return ksToast("Personal dishes stay in your own pantry");
    if (action === "closed") return ksToast("This split is final — nothing left to post");
    const ok = await post(dish);
    ksToast(ok ? `Posted "${dish.name}" to ${kitchen?.name ?? "the pantry"}` : "Couldn't post it — try again");
  };

  return (
    <div className="space-y-4 p-5">
      <KsSheetHeader title="Cooked Dishes" subtitle="Post to pantry or finalize splits anytime" onClose={onClose} />
      <div className="no-scrollbar max-h-[65vh] space-y-3 overflow-y-auto">
        {mine.loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading…</p>
        ) : dishes.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 ks-dark:text-slate-400">No cooked dishes yet.</p>
        ) : (
          dishes.map((dish, i) => {
            const split = isSplit(dish, sentThisSession);
            const inPantry = isInPantry(dish);
            return (
              <div
                key={dish.id}
                style={ksStagger(i)}
                className="stagger-item rounded-2xl border border-slate-200/80 bg-white p-4 ks-dark:border-white/10 ks-dark:bg-[#121821]"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-ks-display text-sm font-bold text-slate-900 ks-dark:text-white">{dish.name}</h3>
                  <KsBadge tone={split ? "emerald" : "amber"}>{split ? "Split ✓" : "Pending"}</KsBadge>
                </div>
                <p className="mt-1 text-xs text-slate-500 tabular-nums ks-dark:text-slate-400">{dishMeta(dish)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {inPantry ? (
                    <KsButton
                      variant="secondary"
                      className="border-emerald-200 bg-emerald-50 text-emerald-700 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-300"
                      onClick={() => void onPost(dish)}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden /> In Pantry
                    </KsButton>
                  ) : (
                    <KsButton variant="secondary" onClick={() => void onPost(dish)}>
                      <PackagePlus className="h-3.5 w-3.5" aria-hidden /> Post to Pantry
                    </KsButton>
                  )}
                  <KsButton variant="primary" onClick={() => onFinalize(dish.id)}>
                    {split ? "Edit Split" : "Finalize Split"}
                  </KsButton>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function usePostDish() {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (dish: KitchenDish): Promise<boolean> => {
      const r = await wrap(() => client.kitchen.postDish(dish.id));
      if (!r.ok) return false;
      putDish(qc, r.data.dish);
      return true;
    },
    [client, qc],
  );
}

// ── The Finalize sheet ────────────────────────────────────────────

function FinalizeSheet({ dishId, onClose, onBack }: { dishId: string; onClose: () => void; onBack: () => void }) {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const mine = useMyDishes(30);
  const dish = mine.dishes.find((d) => d.id === dishId) ?? null;
  const members = useMembersOf(dish?.orgId ?? null);
  if (!dish) {
    return (
      <div className="space-y-4 p-5">
        <KsSheetHeader title="Finalize Split" onBack={onBack} onClose={onClose} />
        <p className="py-8 text-center text-sm text-slate-500">{mine.loading ? "Loading…" : "This dish isn't here any more."}</p>
      </div>
    );
  }
  if (dish.orgId && !members.data && members.loading) {
    return (
      <div className="space-y-4 p-5">
        <KsSheetHeader title={dish.name} onBack={onBack} onClose={onClose} />
        <p className="py-8 text-center text-sm text-slate-500">Loading…</p>
      </div>
    );
  }
  const people = (members.data ?? []).filter((m) => m.role !== "viewer");
  return <FinalizeForm key={dish.id} dish={dish} meId={meId} people={people} onClose={onClose} onBack={onBack} />;
}

function FinalizeForm({
  dish,
  meId,
  people,
  onClose,
  onBack,
}: {
  dish: KitchenDish;
  meId: string | null;
  people: readonly { subjectId: string; displayName: string | null }[];
  onClose: () => void;
  onBack: () => void;
}) {
  const { client } = useSession();
  const qc = useQueryClient();
  const writes = useDishWrites();
  const keys = React.useRef({ finalize: crypto.randomUUID(), correct: crypto.randomUUID() });
  const pool = React.useMemo(() => {
    const ids = people.map((p) => p.subjectId);
    // You first, as the prototype lists you.
    return meId && ids.includes(meId) ? [meId, ...ids.filter((id) => id !== meId)] : ids;
  }, [people, meId]);
  const [draft, setDraft] = React.useState<FinalizeDraft>(() => draftFromDish(dish, pool, meId));
  const [busy, setBusy] = React.useState<null | "draft" | "final">(null);
  const finalized = dish.state === "finalized";
  const personal = dish.orgId === null;
  const result = computeDishShares(dish.totalMinor, draft);
  const left = leftLabel(result);
  const nameOf = (id: string) => (id === meId ? "You" : (people.find((p) => p.subjectId === id)?.displayName ?? "Member"));

  /** Store the shares on the dish (Save Draft, and before Finalize). */
  const saveShares = async (): Promise<KitchenDish | null> => {
    if (personal) return dish;
    const r = await wrap(() => client.kitchen.setDishShares(dish.orgId!, dish.id, modeRequest(draft)));
    if (!r.ok) {
      ksToast(r.error.message || "Couldn't save the split");
      return null;
    }
    putDish(qc, r.data.dish);
    return r.data.dish;
  };

  const onSaveDraft = async () => {
    setBusy("draft");
    const saved = await saveShares();
    setBusy(null);
    if (!saved) return;
    ksToast("Split draft saved — finalize anytime");
    onBack();
  };

  const onFinalize = async () => {
    if (!result.ready) return;
    setBusy("final");
    if (finalized) {
      const r = await wrap(() => client.kitchen.correctDish(dish.orgId!, dish.id, modeRequest(draft), { idempotencyKey: keys.current.correct }));
      setBusy(null);
      if (!r.ok) {
        if (r.status > 0 && r.status < 500) keys.current.correct = crypto.randomUUID();
        return ksToast(r.error.message || "Couldn't update the split");
      }
      keys.current.correct = crypto.randomUUID();
      putDish(qc, r.data.dish);
      refreshMoney(qc, r.data.dish, false);
      ksToast(finalizedToastText(draft.mode, dish.name));
      return onBack();
    }
    const saved = await saveShares();
    if (!saved) return setBusy(null);
    const r = await writes.finalize(saved, keys.current.finalize);
    setBusy(null);
    if (!r.ok) {
      if (r.status > 0 && r.status < 500) keys.current.finalize = crypto.randomUUID();
      return ksToast(r.error.message || "Couldn't finalize the split");
    }
    sentThisSession.add(dish.id);
    ksToast(finalizedToastText(draft.mode, dish.name));
    onBack();
  };

  return (
    <div className="space-y-4 p-5">
      <KsSheetHeader
        eyebrow={finalized ? "Edit Finalized Split" : "Draft / Finalize Split"}
        title={dish.name}
        onBack={onBack}
        onClose={onClose}
      />
      <KsGlassCard className="flex items-end justify-between rounded-2xl p-4">
        <div>
          <span className="text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">Total Cost ({dishServings(dish)} servings)</span>
          <div className="font-ks-display text-2xl font-extrabold tabular-nums text-slate-900 ks-dark:text-white">
            {formatINR(dish.totalMinor / 100, dish.totalMinor % 100 !== 0)}
          </div>
        </div>
        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-300">
          {result.used} used
        </span>
      </KsGlassCard>

      <KsSegmented label="Split mode" options={SPLIT_MODES} value={draft.mode} onChange={(m) => setDraft((d) => setDishSplitMode(d, m))} />

      <div className="no-scrollbar max-h-[40vh] space-y-2 overflow-y-auto">
        {draft.pool.map((id, i) => {
          const on = draft.included.includes(id);
          const share = result.shares[id];
          return (
            <div
              key={id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border p-2.5",
                on
                  ? "border-emerald-400/60 bg-emerald-50/50 ks-dark:bg-emerald-500/10"
                  : "border-slate-200 opacity-55 ks-dark:border-white/10",
              )}
            >
              <button
                type="button"
                aria-pressed={on}
                className="pressable flex min-w-0 items-center gap-2 text-left"
                onClick={() => setDraft((d) => toggleDishSplitMember(d, id, dish.totalMinor))}
              >
                <KsAvatar name={nameOf(id)} index={i} size="sm" />
                <span className={cn("truncate text-sm font-semibold", on ? "text-slate-900 ks-dark:text-white" : "text-slate-500")}>{nameOf(id)}</span>
              </button>
              <div className="flex items-center gap-2">
                {on && draft.mode === "servings" ? (
                  <KsStepper
                    size="sm"
                    min={1}
                    label={`${nameOf(id)}'s servings`}
                    value={draft.servings[id] ?? 1}
                    onChange={(n) => setDraft((d) => stepDishServing(d, id, n - (d.servings[id] ?? 1)))}
                  />
                ) : null}
                {on && draft.mode === "exact" ? (
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-500">
                    ₹
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      aria-label={`${nameOf(id)}'s amount`}
                      className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-right text-xs font-bold text-slate-900 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
                      value={draft.exact[id] ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraft((d) => updateDishCustomInput(d, "exact", id, v));
                      }}
                    />
                  </label>
                ) : null}
                {on && draft.mode === "percent" ? (
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-500">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      aria-label={`${nameOf(id)}'s percent`}
                      className="w-12 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-right text-xs font-bold text-slate-900 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
                      value={draft.pct[id] ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraft((d) => updateDishCustomInput(d, "pct", id, v));
                      }}
                    />
                    %
                  </label>
                ) : null}
                <span className={cn("w-16 text-right text-xs font-bold tabular-nums", on && share != null ? "text-emerald-600 ks-dark:text-emerald-400" : "text-slate-400")}>
                  {on && share != null ? formatINR(share / 100, true) : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {left ? <p className="text-center text-xs font-bold text-amber-600 ks-dark:text-amber-400" role="status">{left}</p> : null}

      <div className="grid grid-cols-2 gap-2">
        <KsButton variant="secondary" disabled={busy !== null || finalized || personal} onClick={() => void onSaveDraft()}>
          {busy === "draft" ? "Saving…" : "Save Draft"}
        </KsButton>
        <KsButton variant="primary" disabled={busy !== null || !result.ready || (finalized && personal)} onClick={() => void onFinalize()}>
          {busy === "final" ? "Splitting…" : finalized ? "Update Split" : "Finalize & Split"}
        </KsButton>
      </div>
    </div>
  );
}
