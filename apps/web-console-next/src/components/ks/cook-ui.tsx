"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Pause, Play, Search, Timer, Trash2, Utensils, UtensilsCrossed, X } from "lucide-react";
import type { KitchenRecipe } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/components/kitchen/data";
import { canEditRecipe, parseRecipeRef } from "@/components/kitchen/recipes";
import { useRecipe, useRecipeMatch } from "@/components/kitchen/recipes-data";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { usePathParam } from "@/lib/page-param";
import { useMyDishes } from "@/components/kitchen/cooks-data";
import { formatINR } from "./format";
import { KsCookedSheets } from "./cooked-ui";
import { initialsOf } from "./avatar";
import { ksToast } from "./toast";
import { KsSettingsSheet } from "./settings-sheet";
import { KsCheckbox, KsGlassCard, KsScreen, KsStickyHeader, KsTabScreen, ksStagger } from "./ui";
import {
  COOK_FILTERS,
  PERSONAL_KITCHEN,
  PRESETS,
  checkedCount,
  cookDishRequest,
  draftFactorMilli,
  draftFromRecipe,
  draftLinesInput,
  draftRatio,
  draftServings,
  estCostMinor,
  formatSec,
  mainOf,
  minusTarget,
  missingBadge,
  plusTarget,
  presetActive,
  presetTarget,
  rankRecipes,
  scaleDraft,
  secondsLeft,
  setLineQty,
  sourceWord,
  stepTimerLabel,
  stepTimerMinutes,
  toggleLine,
  toggleStep,
  type CookDraft,
  type CookFilter,
} from "./cook";
import { useActiveKitchen, useCookEntries, useCookFromRecipe, useCookTimers, useKitchenStock, useSaveTweaks, type CookTimer } from "./cook-data";
import { CATALOGUE_SPECS, findCatalogueRecipe, findCatalogueSpec, photoForRecipe } from "./recipe-catalogue";
import { useCachedRecipeImage, warmRecipeImageCache } from "./recipe-image-cache";

/**
 * The Cook tab and the recipe's cook page (cookpool-shared-kitchen KS-6;
 * prototype `renderCookView`, parity-inventory.md §2.2, §2.3).
 */

export const COOKED_SHEET_HREF = "/cook?sheet=cooked";
export const SETTINGS_SHEET_HREF = "/cook?sheet=settings";

export function cookPageHref(recipeId: string): string {
  return `/recipes/${encodeURIComponent(recipeId)}/cook`;
}

const CARD = "bg-white ks-dark:bg-[#1C1612] rounded-2xl border border-slate-200/80 ks-dark:border-white/10";

/** Dish photo backed by memory + Cache Storage with graceful Mud & Clay gradient fallback. */
function RecipeArt({ photoUrl, alt, className }: { photoUrl?: string | null; alt?: string; className?: string }) {
  const [failed, setFailed] = React.useState(false);
  const { src, isCached } = useCachedRecipeImage(photoUrl);
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt ?? ""}
        loading={isCached ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFailed(true)}
        className={cn("absolute inset-0 h-full w-full object-cover", className)}
      />
    );
  }
  return (
    <div
      className={cn("absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#8C6239] via-[#6F4E37] to-[#2B2118]", className)}
      aria-hidden
    >
      <UtensilsCrossed className="h-14 w-14 text-white/25" strokeWidth={1.5} />
    </div>
  );
}

// ── The tab ───────────────────────────────────────────────────────

export function KsCookTab() {
  const router = useKitchenRouter();
  const params = useSearchParams();
  const sheet = params?.get("sheet") ?? null;
  const kitchen = useActiveKitchen();
  const profile = useProfile();
  const { entries, loading, error } = useCookEntries(kitchen?.key ?? null);
  const pending = useMyDishes(14).dishes.filter((d) => d.state === "draft" || d.state === "open").length;
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<CookFilter>("all");
  const ranked = rankRecipes(entries, filter, search);
  const me = profile.data?.displayName ?? profile.data?.email ?? "";

  React.useEffect(() => {
    warmRecipeImageCache(CATALOGUE_SPECS.map((s) => s.photoUrl));
  }, []);

  return (
    <KsTabScreen>
      <KsStickyHeader className="space-y-4 px-5 pb-3.5 pt-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.push(COOKED_SHEET_HREF)}
            className="pressable flex items-center gap-2 rounded-full bg-[#FBF1E4] px-4 py-2 text-xs font-bold text-[#2B2118] shadow-sm ks-dark:bg-[#9C6644]/25 ks-dark:text-[#F5EDE4]"
          >
            <Utensils className="h-3.5 w-3.5 text-[#8C6239] ks-dark:text-[#E6CCB2]" aria-hidden />
            <span>Cooked{pending ? ` (${pending})` : ""}</span>
          </button>
          <button
            type="button"
            aria-label="Settings & Profile"
            onClick={() => router.push(SETTINGS_SHEET_HREF)}
            className="pressable flex h-11 w-11 items-center justify-center rounded-full bg-[#FBF1E4] font-ks-display text-sm font-extrabold text-[#2B2118] shadow-sm ks-dark:bg-[#9C6644]/30 ks-dark:text-white"
          >
            {me ? initialsOf(me).slice(0, 1) : "?"}
          </button>
        </div>

        <div>
          <h1 className="font-ks-display text-[26px] font-extrabold leading-[1.15] tracking-tight text-[#1E1926] ks-dark:text-white">
            Learn New
            <br />
            Dishes With Us
          </h1>
        </div>

        <div className="flex items-center gap-2.5 rounded-2xl bg-[#F2F2F5] px-4 py-2.5 ks-dark:bg-white/10">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search recipes"
            placeholder="Search recipes..."
            className="flex-1 bg-transparent text-xs font-medium text-[#2B2118] placeholder-slate-400 focus:outline-none ks-dark:text-white"
          />
          {search ? (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {COOK_FILTERS.map((f) => {
            const label = f.id === "ready" ? "Ready now" : f.label;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "pressable shrink-0 rounded-full px-4 py-2 text-xs transition",
                  active
                    ? "bg-[#1C1924] font-bold text-white shadow-sm ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                    : "border border-stone-200/90 bg-white font-semibold text-stone-600 ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-slate-300",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </KsStickyHeader>
      <div className="space-y-4 px-5 pb-6 pt-1">
        {loading ? (
          <div className="space-y-4" aria-hidden>
            <Skeleton className="h-56 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
        ) : error ? (
          <p className="py-6 text-center text-xs text-slate-400">Couldn&apos;t load recipes. {error}</p>
        ) : (
          <div className="space-y-4">
            {ranked.map(({ recipe, match }, idx) => {
              const spec = findCatalogueSpec(recipe.id);
              const photo = photoForRecipe(recipe.id, recipe.name);
              return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => router.push(cookPageHref(recipe.id))}
                style={ksStagger(idx)}
                className={cn("stagger-item pressable block w-full overflow-hidden text-left shadow-sm", CARD)}
              >
                <div className="relative h-48 overflow-hidden">
                  <RecipeArt photoUrl={photo} alt={recipe.name} />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                  <div className="absolute left-3 right-3 top-3 flex items-center justify-between">
                    {match ? (
                      <span
                        className={cn(
                          "rounded-lg px-3 py-1 text-[11px] font-bold shadow-sm",
                          match.missingCount === 0 ? "bg-[#9C6644] text-white" : "bg-white/95 text-[#2B2118]",
                        )}
                      >
                        {missingBadge(match.missingCount)}
                      </span>
                    ) : (
                      <span />
                    )}
                    {recipe.minutes !== null ? (
                      <span className="rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
                        {recipe.minutes} min
                      </span>
                    ) : null}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E6CCB2]">
                      {spec?.region ?? sourceWord(recipe)}
                      {match ? ` · ${match.matchPct}% match` : ""}
                    </span>
                    <h2 className="mt-0.5 font-ks-display text-lg font-bold leading-snug text-white">{recipe.name}</h2>
                  </div>
                </div>
                <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-500 ks-dark:text-slate-400">
                  <span className="font-medium tabular-nums">
                    {spec ? `${spec.kcal} kcal · ${spec.proteinG}g protein` : `${recipe.lineCount} ingredients · serves ${recipe.serves}`}
                  </span>
                  <span className="flex items-center gap-1 font-bold text-[#8C6239] ks-dark:text-[#C89F7B]">
                    Open &amp; Scale <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </div>
              </button>
              );
            })}
          </div>
        )}
      </div>
      {/* KS-7 mounts the Cooked Dishes drawer here (`?sheet=cooked`); KS-10 the Settings sheet (`?sheet=settings`). */}
      <div data-ks-cook-sheet={sheet ?? ""} hidden />
      <KsSettingsSheet />
      <KsCookedSheets />
    </KsTabScreen>
  );
}

// ── The cook page ─────────────────────────────────────────────────

export function KsRecipeCookScreen() {
  const recipeId = parseRecipeRef(usePathParam("/recipes/:recipeId/cook", "recipeId"));
  const catalogueRecipe = findCatalogueRecipe(recipeId);
  const recipe = useRecipe(catalogueRecipe ? null : recipeId);
  if (catalogueRecipe) {
    return <CookPage key={catalogueRecipe.id} recipe={catalogueRecipe} isCatalogue />;
  }
  if (!recipeId || recipe.error) {
    return (
      <KsScreen>
        <p className="px-5 py-10 text-center text-sm text-slate-500">{recipe.error?.message ?? "This recipe isn't here."}</p>
      </KsScreen>
    );
  }
  if (!recipe.data) {
    return (
      <KsScreen>
        <div className="space-y-4 px-5 pt-4" aria-hidden>
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </KsScreen>
    );
  }
  return <CookPage key={recipe.data.recipe.id} recipe={recipe.data.recipe} />;
}

function CookPage({ recipe, isCatalogue = false }: { recipe: KitchenRecipe; isCatalogue?: boolean }) {
  const router = useKitchenRouter();
  const kitchen = useActiveKitchen();
  const [draft, setDraft] = React.useState<CookDraft>(() => draftFromRecipe(recipe));
  const factor = draftFactorMilli(draft);
  const match = useRecipeMatch(isCatalogue ? null : recipe.id, factor);
  const { prices, stock } = useKitchenStock();
  const saveTweaks = useSaveTweaks();
  const cook = useCookFromRecipe();
  const [busy, setBusy] = React.useState(false);
  const main = mainOf(draft.lines);
  const ratio = draftRatio(draft);
  const kitchenKey = kitchen?.key ?? null;
  const cost = kitchenKey && !isCatalogue ? estCostMinor(draft, match.data?.lines, kitchenKey, prices) / 100 : 0;

  const onSave = async () => {
    if (isCatalogue || !canEditRecipe(recipe)) return ksToast("Only your own recipes take tweaks");
    const r = await saveTweaks(recipe.id, { lines: draftLinesInput(recipe, draft) });
    if (!r.ok) return ksToast(r.error.message);
    setDraft((d) => ({ ...d, baseMainQty: d.mainQty, lines: d.lines.map((l) => ({ ...l, baseQty: l.qty })) }));
    ksToast(`Saved "${recipe.name}" recipe tweaks`);
  };

  const onCooked = async () => {
    if (!draft.lines.some((l) => l.checked && (l.qty ?? 0) > 0)) return ksToast("Select at least one ingredient");
    if (!kitchenKey) return ksToast("Still reading your kitchen");
    if (!isCatalogue && !match.data) return ksToast("Still reading your pantry");
    setBusy(true);
    const request = isCatalogue
      ? {
          name: recipe.name,
          orgId: kitchenKey === PERSONAL_KITCHEN ? null : kitchenKey,
          portionsHalf: draftServings(recipe.serves, draft) * 2,
          splitMode: "assign" as const,
          ingredients: [],
        }
      : cookDishRequest({ name: recipe.name, recipeId: recipe.id, kitchen: kitchenKey, serves: recipe.serves, draft, matchLines: match.data!.lines, stock });
    const r = await cook(request);
    setBusy(false);
    if (!r.ok) return ksToast(r.error.message);
    router.push(COOKED_SHEET_HREF);
    ksToast(`Saved "${recipe.name}" (${draftServings(recipe.serves, draft)} servings)`);
  };

  return (
    <KsScreen className="fixed inset-0 z-[5] mx-0 min-h-0 overflow-hidden pt-[env(safe-area-inset-top)] pb-[calc(max(10px,env(safe-area-inset-bottom))+64px)] md:static md:-mx-0 md:h-[calc(100dvh-8rem)] md:pb-0 md:pt-0">
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/50 px-5 pb-3 pt-4 ks-dark:border-white/10">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.push("/cook")}
            className="pressable flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <span className="truncate font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">{recipe.name}</span>
          <button
            type="button"
            onClick={() => void onSave()}
            className="pressable rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#6F4E37] shadow-sm ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-[#C89F7B]"
          >
            Save
          </button>
        </div>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 pb-6 pt-3">
          <div className="relative h-44 overflow-hidden rounded-2xl shadow-sm">
            <RecipeArt photoUrl={photoForRecipe(recipe.id, recipe.name)} alt={recipe.name} />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
              <div>
                <span className="text-[11px] font-bold text-[#E6CCB2]">
                  {recipe.minutes !== null ? `${recipe.minutes} min · ` : ""}serves {draftServings(recipe.serves, draft)}
                </span>
                <h1 className="font-ks-display text-lg font-bold leading-snug text-white">{recipe.name}</h1>
              </div>
              <span className="rounded-lg bg-white/95 px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#2B2118]">{formatINR(Math.round(cost))}</span>
            </div>
          </div>

          {main ? (
            <KsGlassCard className="space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6239] ks-dark:text-[#C89F7B]">Main Ingredient Ratio</span>
                  <p className="font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">{main.name}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" aria-label="Less" onClick={() => setDraft((d) => scaleDraft(d, minusTarget(d.mainQty)))} className={STEP_BUTTON}>
                    −
                  </button>
                  <QtyInput
                    value={draft.mainQty}
                    label={`${main.name} amount`}
                    onCommit={(v) => setDraft((d) => scaleDraft(d, v))}
                    className="w-16 rounded-lg border border-slate-200 bg-white py-1 text-center font-ks-display text-base font-extrabold tabular-nums text-[#2B2118] ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white"
                  />
                  <span className="text-xs font-bold text-slate-500">{main.unit}</span>
                  <button type="button" aria-label="More" onClick={() => setDraft((d) => scaleDraft(d, plusTarget(d.mainQty)))} className={STEP_BUTTON}>
                    +
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {PRESETS.map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    aria-pressed={presetActive(draft, mult)}
                    onClick={() => setDraft((d) => scaleDraft(d, presetTarget(d, mult)))}
                    className={cn(
                      "pressable flex-1 rounded-lg py-1.5 text-[11px] font-bold",
                      presetActive(draft, mult)
                        ? "bg-[#4A3728] text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
                        : "bg-white/80 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                    )}
                  >
                    {mult}x
                  </button>
                ))}
              </div>
            </KsGlassCard>
          ) : null}

          <div className={cn("space-y-2.5 p-4", CARD)}>
            <div className="flex items-center justify-between">
              <h2 className="font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">
                Ingredients ({checkedCount(draft)}/{draft.lines.length})
              </h2>
              <span className="text-[11px] text-slate-400">Uncheck or edit qty</span>
            </div>
            <div className="divide-y divide-slate-100 ks-dark:divide-white/5">
              {draft.lines.map((l) => (
                <div key={l.position} className={cn("flex items-center justify-between gap-2 py-2.5", l.checked ? "" : "opacity-45")}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={l.checked}
                    onClick={() => setDraft((d) => toggleLine(d, l.position))}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <KsCheckbox checked={l.checked} size="sm" />
                    <span className="truncate text-xs font-semibold text-[#2B2118] ks-dark:text-white">{l.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {l.qty !== null ? (
                      <>
                        <QtyInput
                          value={l.qty}
                          label={`${l.name} amount`}
                          onCommit={(v) => setDraft((d) => setLineQty(d, l.position, v))}
                          className="w-16 rounded-lg bg-slate-100 px-2 py-1 text-right text-xs font-bold tabular-nums text-[#2B2118] focus:outline-none ks-dark:bg-white/10 ks-dark:text-white"
                        />
                        <span className="w-7 text-[11px] text-slate-500">{l.unit}</span>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-500">to taste</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Steps recipe={recipe} draft={draft} onToggle={(i) => setDraft((d) => toggleStep(d, i))} />

          <button
            type="button"
            disabled={busy}
            onClick={() => void onCooked()}
            className="pressable w-full rounded-xl bg-[#4A3728] py-3.5 text-sm font-bold text-white shadow-md disabled:opacity-60 ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
          >
            Cooked! Save ({formatINR(Math.round(cost))})
          </button>
          <span className="sr-only">Scaled {ratio.toFixed(2)}x</span>
        </div>
      </div>
    </KsScreen>
  );
}

const STEP_BUTTON =
  "pressable h-8 w-8 rounded-lg border border-slate-200 bg-white text-sm font-bold ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-white";

/** A number field that commits on change-and-leave (the prototype's `onchange`) and follows outside changes. */
function QtyInput({ value, onCommit, label, className }: { value: number; onCommit: (v: number) => void; label: string; className?: string }) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = parseFloat(text);
    if (String(value) !== text) onCommit(Number.isFinite(v) ? v : 0);
  };
  return (
    <input
      type="number"
      step="any"
      min={0}
      inputMode="decimal"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className={className}
    />
  );
}

// ── Steps and their timers ────────────────────────────────────────

function Steps({ recipe, draft, onToggle }: { recipe: KitchenRecipe; draft: CookDraft; onToggle: (i: number) => void }) {
  const timers = useCookTimers();
  const [now, setNow] = React.useState(() => Date.now());
  const rung = React.useRef(new Set<string>());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  // A running timer that reaches 0 rings here once (and its server push is cancelled, so the phone isn't pinged twice).
  React.useEffect(() => {
    for (const t of timers.timers) {
      if (t.endsAt && t.serverId && secondsLeft(t.endsAt, now) === 0 && !rung.current.has(t.id)) {
        rung.current.add(t.id);
        ksToast(`Timer done: ${t.label}!`);
        timers.cancel(t.serverId);
      }
    }
  }, [now, timers]);

  if (!recipe.steps.length) return null;
  const live = timers.timers.filter((t) => !rung.current.has(t.id));
  return (
    <>
      {live.length ? (
        <div className={cn("space-y-2.5 p-4", CARD)}>
          <h2 className="font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">Kitchen Timers</h2>
          {live.map((t) => (
            <TimerRow key={t.id} timer={t} now={now} timers={timers} />
          ))}
        </div>
      ) : null}
      <div className={cn("space-y-2.5 p-4", CARD)}>
        <h2 className="font-ks-display text-sm font-bold text-[#2B2118] ks-dark:text-white">Steps</h2>
        {recipe.steps.map((text, i) => {
          const minutes = stepTimerMinutes(recipe.guidedSteps?.[i]);
          const done = !!draft.steps[i];
          return (
            <div key={i} className="space-y-2">
              <div
                role="button"
                tabIndex={0}
                aria-pressed={done}
                onClick={() => onToggle(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") (e.preventDefault(), onToggle(i));
                }}
                className={cn("flex cursor-pointer gap-2.5 rounded-xl bg-slate-50 p-3 ks-dark:bg-white/5", done ? "line-through opacity-50" : "")}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EDE0D4] text-xs font-bold text-[#6F4E37] ks-dark:bg-[#9C6644]/20 ks-dark:text-[#E6CCB2]">
                  {i + 1}
                </span>
                <p className="text-xs leading-relaxed text-slate-700 ks-dark:text-slate-200">{text}</p>
              </div>
              {minutes ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await timers.start(stepTimerLabel(recipe.name, i), minutes * 60);
                    ksToast(ok ? `Started ${minutes}m timer` : "Couldn't start the timer");
                  }}
                  className="pressable ml-7 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#6F4E37] ks-dark:border-white/10 ks-dark:bg-white/10 ks-dark:text-[#C89F7B]"
                >
                  <Timer className="h-3.5 w-3.5" aria-hidden />
                  <span>Start {minutes}m timer</span>
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </>
  );
}

function TimerRow({ timer, now, timers }: { timer: CookTimer; now: number; timers: ReturnType<typeof useCookTimers> }) {
  const left = timer.endsAt ? secondsLeft(timer.endsAt, now) : (timer.pausedSec ?? 0);
  const running = !!timer.endsAt;
  return (
    <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4 ks-dark:bg-white/5">
      <div>
        <p className="text-sm font-semibold text-[#2B2118] ks-dark:text-white">{timer.label}</p>
        <p className="mt-0.5 font-ks-display text-2xl font-extrabold tabular-nums text-[#8C6239] ks-dark:text-[#C89F7B]">{formatSec(left)}</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (running ? timers.pause(timer, left) : void timers.resume(timer))}
          className="pressable inline-flex items-center gap-1 rounded-xl bg-[#4A3728] px-3.5 py-2 text-xs font-bold text-white ks-dark:bg-[#9C6644] ks-dark:text-slate-950"
        >
          {running ? <Pause className="h-3 w-3" aria-hidden /> : <Play className="h-3 w-3" aria-hidden />}
          {running ? "Pause" : "Start"}
        </button>
        <button
          type="button"
          aria-label={`Delete ${timer.label}`}
          onClick={() => timers.remove(timer)}
          className="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ks-dark:bg-rose-500/15"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
