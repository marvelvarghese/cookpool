"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { FoodIcon } from "@/components/kitchen/food-icon-ui";
import { foodIconFor } from "@/components/kitchen/food-icons";
import { SERVING_STEP_MILLI, SERVING_WORDS, type ServingWord } from "@saas/contracts/kitchen";
import { servingAmount, servingWordFor, type Serving } from "@/components/kitchen/dish";
import type { DishSplitMode, KitchenItem, MyGroupBalance } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { useProfile } from "@/components/kitchen/data";
import { CLOSE_44, KCard, K_BUTTON, K_BUTTON_QUIET } from "@/components/kitchen/kit";
import { BackButton } from "@/components/kitchen/back-ui";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { MAIN_BUTTON, MainButtonLabel } from "@/components/kitchen/faces-ui";
import { useMinWidth } from "@/components/kitchen/use-min-width";
import { MAX_MINOR, formatMinor } from "@/components/kitchen/money";
import { useMemberNames, useMyBalances, useMyRoles } from "@/components/kitchen/people-data";
import { useItemsByRef, useKitchenItem, useMembersOf } from "@/components/kitchen/pantry-data";
import { itemRefParam, parseItemRef, type ItemRef } from "@/components/kitchen/pantry";
import { useCookDish, useCookableItems } from "@/components/kitchen/dish-maker-data";
import {
  EaterList,
  LineCard,
  LineTable,
  PantryPanel,
  SharePicker,
  SplitModeCards,
  ValueStepper,
} from "@/components/kitchen/dish-maker-ui";
import {
  DEFAULT_PORTIONS,
  DISH_NAME_MAX,
  EXTRAS_STEP_MINOR,
  JUST_ME,
  MAX_DISH_INGREDIENTS,
  MAX_PORTIONS,
  SPLIT_MODES,
  addPantryLine,
  cookRequest,
  cookedText,
  costLine,
  ctaLabel,
  defaultShare,
  dishCurrency,
  dishHref,
  dishProblem,
  dishTotals,
  eaterView,
  lineMax,
  lineQty,
  lineStep,
  lineView,
  linesCurrency,
  pantriesText,
  portionsText,
  refreshLines,
  shareChoice,
  sharesRequest,
  startingHalves,
  stepDishAmount,
  stepLineCount,
  switchLine,
  withLeft,
  withQty,
  type DishForm,
  type DishLine,
  type NewItemDraft,
  type NewLine,
} from "@/components/kitchen/dish-maker";
import {
  fromBeforeTerm,
  mergeRecipeLines,
  missingDraft,
  missingFor,
  newLineFromMissing,
  recipeFill,
  recipeSuggestion,
  resolvePending,
  shownSuggestions,
  type MissingIngredient,
  type PendingIngredient,
} from "@/components/kitchen/from-before";
import { useRecipes } from "@/components/kitchen/from-before-data";
import { SuggestionList, useTypeahead } from "@/components/kitchen/from-before-ui";
import { newFrame } from "@/lib/features";
import { cookSessions } from "@/lib/cook-session-store";
import { SESSION_PATH, addItemLine, blankSession, isEmptySession } from "@/components/kitchen/cook-session";
import { cookPageShows } from "@/components/kitchen/cook-hub";
import { CookHub } from "@/components/kitchen/cook-hub-ui";
import { KsCookTab } from "@/components/ks/cook-ui";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";

const NO_GROUPS: readonly MyGroupBalance[] = [];

/**
 * Cook (CP-15; SM-15 under the seven rules, the canvas's "Cook again") — one
 * dish from any mix of pantries and things just bought. Phones: the dish's
 * name, its ingredients (each with where it is from, what it costs and
 * whether it is yours or you owe its buyer, a stepper and what is left), "Add
 * from any pantry" — a sheet over the page with its own one scroll (a search
 * over every pantry you cook from, and "Bought it just now?") — extras and
 * portions, who to share it with (a group, or just you) and, for a group, who
 * ate: Everyone claims · I'll assign. One green main button stays above the
 * tab bar and carries the cost in one line: "Cook & post to Flat 4B" over
 * "₹156.00 · 4 portions · ₹39.00 each" (the dark cost card and the note
 * about what nets against what are gone). From 900px: the pantry as a panel
 * beside the dish, the dish as a table, the button in the title row. Every
 * number is the engine's. `/cook?item=me:itm_…` (Cook with it) starts with
 * that item in the dish. Cooking opens the dish's page, with a ten-second
 * Undo.
 *
 * Cook again (SM-9): as the dish's name is typed, dishes cooked before show
 * under it ("Egg fried rice · 3× · 5 portions · ₹156"). Picking one fills the
 * portions, the extras, who it is for and the ingredients, each from an item
 * usable now at last time's amount; one with nothing to take it from reads
 * "Not in a pantry · add it" and opens "Bought it just now?" for it.
 *
 * In the new frame (cookpool-recipes RC-5, everywhere but prod) `/cook` is
 * the Cook hub instead — Start cooking, Cook now, My recipes (`CookHub`) —
 * and Cook with it (`?item=`) puts the item in the cooking session, the
 * canvas's dish page (cookpool-canvas CV-7, `cookPageShows`).
 */
export default function CookPage() {
  const searchParams = useSearchParams();
  const item = searchParams?.get("item") ?? null;
  // cookpool-shared-kitchen KS-6: the Cook tab is the prototype's recipe list; Cook with it (`?item=`) keeps its flow.
  if (!item) return <KsCookTab />;
  const shows = cookPageShows(newFrame(), item);
  if (shows === "hub") return <CookHub />;
  const linked = parseItemRef(item);
  if (shows === "session") return <CookWithItem linked={linked} />;
  return <CookScreen key={linked ? itemRefParam(linked) : "new"} linked={linked} />;
}

/** Cook with it in the new frame (CV-7): the item goes into the session (one already open, else a new one), then the dish page. */
function CookWithItem({ linked }: { linked: ItemRef | null }) {
  const router = useKitchenRouter();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const item = useKitchenItem(linked);
  const done = React.useRef(false);
  React.useEffect(() => {
    if (done.current || !meId || (linked && !item.data && !item.error)) return;
    done.current = true;
    if (item.data) {
      const open = cookSessions.read(meId);
      cookSessions.write(meId, addItemLine(open && !isEmptySession(open) ? open : blankSession(new Date()), item.data));
    }
    router.replace(SESSION_PATH);
  }, [meId, linked, item.data, item.error, router]);
  return <Skeleton className="h-8 w-48" aria-hidden />;
}

function CookScreen({ linked }: { linked: ItemRef | null }) {
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  if (meId) return <DishMaker linked={linked} meId={meId} />;
  if (profile.error) {
    return (
      <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted-foreground">Couldn&apos;t load your account. {profile.error.message}</p>
        <Button variant="ghost" className={K_BUTTON_QUIET} onClick={profile.reload}>
          Try again
        </Button>
      </KCard>
    );
  }
  return (
    <div className="space-y-5" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-14 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-[20px]" />
      <Skeleton className="h-48 w-full rounded-[22px]" />
    </div>
  );
}

function DishMaker({ linked, meId }: { linked: ItemRef | null; meId: string }) {
  const router = useKitchenRouter();
  const balances = useMyBalances();
  const groups = balances.data?.groups ?? NO_GROUPS;
  const { roles, loading: rolesLoading } = useMyRoles();
  const recentSlugs = useRecentGroupSlugs();
  const cookDish = useCookDish();
  const [eatersOpen, setEatersOpen] = React.useState(false);
  const [servingWord, setServingWord] = React.useState<ServingWord>("portion");
  const serving: Serving = { word: servingWord, perHalfMilli: SERVING_STEP_MILLI[servingWord] };

  const [name, setName] = React.useState("");
  const [lines, setLines] = React.useState<readonly DishLine[]>([]);
  const [extrasMinor, setExtras] = React.useState(0);
  const [portionsHalf, setPortionsHalf] = React.useState(DEFAULT_PORTIONS * 2);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<DishSplitMode>("claims");
  const [assigned, setAssigned] = React.useState<{ orgId: string; halves: Record<string, number> } | null>(null);
  const [panelOpen, setPanelOpen] = React.useState(false);
  // From 900px the pantry is a panel beside the dish; on a phone it is a sheet over it (SM-15).
  const wide = useMinWidth(900);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [linkNote, setLinkNote] = React.useState<string | null>(null);
  const [showProblem, setShowProblem] = React.useState(false);
  const idemKey = React.useRef(crypto.randomUUID());
  const seq = React.useRef(0);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const ingredientsRef = React.useRef<HTMLHeadingElement>(null);
  const addRef = React.useRef<HTMLButtonElement>(null);
  const nameFieldRef = React.useRef<HTMLDivElement>(null);
  // Cook again: what the last pick put in (a new pick replaces it), what it
  // still reads, and what is in no pantry now.
  const recipeKeys = React.useRef<ReadonlySet<string>>(new Set());
  const [pending, setPending] = React.useState<readonly PendingIngredient[]>([]);
  const [missing, setMissing] = React.useState<readonly MissingIngredient[]>([]);
  const [buy, setBuy] = React.useState<{ draft: NewItemDraft; seq: number } | null>(null);

  // Cook with it: the item goes in once it is read (and known to be yours to use).
  const linkedItem = useKitchenItem(linked);
  const linkedDone = React.useRef(false);
  React.useEffect(() => {
    if (!linked || linkedDone.current) return;
    if (linkedItem.error) {
      linkedDone.current = true;
      setLinkNote("That item isn't in a pantry you cook from.");
      return;
    }
    const item = linkedItem.data;
    if (!item || (linked.kind === "group" && rolesLoading)) return;
    linkedDone.current = true;
    if (item.state !== "active" || item.qtyLeftMilli <= 0) {
      setLinkNote(`Nothing is left of ${item.name}.`);
    } else if (linked.kind === "group" && roles.get(linked.orgId) === "viewer") {
      setLinkNote(`You only view ${item.pantry.kind === "group" ? item.pantry.name : "that group"}.`);
    } else {
      setLines((cur) => addPantryLine(cur, item));
    }
  }, [linked, linkedItem.data, linkedItem.error, roles, rolesLoading]);

  // What is in the dish, as read now: someone may have used some meanwhile.
  const cookable = useCookableItems();
  const usable = React.useMemo(
    () => new Map<string, KitchenItem>((cookable.data ?? []).map((i) => [i.id, i] as const)),
    [cookable.data],
  );
  React.useEffect(() => {
    if (!cookable.data) return;
    setLines((cur) => refreshLines(cur, usable));
  }, [cookable.data, usable]);

  // A picked dish's ingredient the usable-items list doesn't hold (it lists
  // 100) is read on its own, once the list has loaded, for its price.
  const listed = cookable.data !== null || cookable.error !== null;
  const toRead = React.useMemo(
    () => (listed ? pending.filter((p) => !usable.has(p.ref.itemId)).map((p) => p.ref) : []),
    [listed, pending, usable],
  );
  const read = useItemsByRef(toRead);
  React.useEffect(() => {
    if (pending.length === 0) return;
    const r = resolvePending(pending, { usable, read });
    if (r.pending.length === pending.length) return;
    const merged = mergeRecipeLines(lines, new Set(), r.lines);
    recipeKeys.current = new Set([...recipeKeys.current, ...merged.keys]);
    setLines(merged.lines);
    setPending(r.pending);
    if (r.missing.length > 0) setMissing((cur) => [...cur, ...r.missing]);
  }, [pending, usable, read, lines]);

  // Who it is for: the cook's pick, else the linked item's group or the group opened last.
  const pickedGroup = picked && picked !== JUST_ME ? (groups.find((g) => g.orgId === picked) ?? null) : null;
  const share =
    picked ??
    defaultShare(groups, { linkedOrgId: linked?.kind === "group" ? linked.orgId : null, recentSlugs, currency: linesCurrency(lines) });
  const shareGroup = share === JUST_ME ? null : (groups.find((g) => g.orgId === share) ?? null);
  const effectiveShare = shareGroup ? shareGroup.orgId : JUST_ME;
  const currency = dishCurrency(lines, shareGroup?.currency ?? null);
  // What a new ingredient must count in: the group you picked, else what is already in the dish.
  const addCurrency = pickedGroup?.currency ?? linesCurrency(lines);

  const assigning = shareGroup !== null && mode === "assign";
  const members = useMembersOf(shareGroup ? shareGroup.orgId : null);
  const names = useMemberNames(members.data);
  const roster = React.useMemo(() => (members.data ? members.data.map((m) => m.subjectId) : null), [members.data]);
  const halves =
    assigned && shareGroup && assigned.orgId === shareGroup.orgId ? assigned.halves : startingHalves(meId, portionsHalf);

  const totals = dishTotals({ lines, extrasMinor, portionsHalf, meId, currency });
  const eaters =
    assigning && roster ? eaterView({ roster, meId, halves, totalMinor: totals.totalMinor, portionsHalf, names }) : null;
  const form: DishForm = { name, lines, extrasMinor, portionsHalf, share: effectiveShare, mode };
  const problem = dishProblem({ form, currency, eaters });
  const waiting = balances.loading || (assigning && roster === null && !members.error);
  const blocked = assigning && members.error !== null;
  const label = ctaLabel({ share: effectiveShare, groupName: shareGroup?.name ?? null, mode, problem });
  // The cost card's five lines are one line on the button (SM-15).
  const cost = costLine(totals);
  const views = lines.map((l) => lineView(l, { meId, names, currency }));
  const fromText = pantriesText(lines);
  const full = lines.length >= MAX_DISH_INGREDIENTS;
  const shown = shareChoice(effectiveShare, groups);
  const alert = error ?? (showProblem && problem?.message ? problem.message : null);

  const setQty = (key: string, qtyMilli: number, delta?: 1 | -1) => {
    const line = lines.find((l) => l.key === key);
    if (!line) return;
    setError(null);
    const max = lineMax(line);
    const next = delta ? stepDishAmount(lineQty(line), delta, lineStep(line), max) : Math.min(qtyMilli, max);
    if (next <= 0) {
      setLines((cur) => cur.filter((l) => l.key !== key));
      // A line taken out leaves nothing to focus: go back to the list's heading.
      window.requestAnimationFrame(() => ingredientsRef.current?.focus());
      return;
    }
    setLines((cur) => cur.map((l) => (l.key === key ? withQty(l, Math.min(next, lineMax(l))) : l)));
  };
  // A line counted in its measure (SM-14): a step of the count, and the [onions | g] switch.
  const stepCount = (key: string, delta: 1 | -1) => {
    const line = lines.find((l) => l.key === key);
    if (!line || line.kind !== "pantry") return;
    setError(null);
    const next = stepLineCount(line, delta);
    if (!next) {
      setLines((cur) => cur.filter((l) => l.key !== key));
      window.requestAnimationFrame(() => ingredientsRef.current?.focus());
      return;
    }
    setLines((cur) => cur.map((l) => (l.key === key ? next : l)));
  };
  const switchSide = (key: string, side: "measure" | "unit") => {
    setError(null);
    setLines((cur) => cur.map((l) => (l.key === key && l.kind === "pantry" ? switchLine(l, side) : l)));
  };
  const addItem = (item: KitchenItem) => {
    setError(null);
    setShowProblem(false);
    setLines((cur) => addPantryLine(cur, item));
  };
  const addNew = (line: NewLine) => {
    setError(null);
    setShowProblem(false);
    // Bought for an ingredient that was in no pantry: last time's amount goes in.
    const was = missingFor(line, missing);
    if (was) setMissing((cur) => cur.filter((m) => m.key !== was.key));
    setLines((cur) => [...cur, was ? newLineFromMissing(line, was) : line]);
  };
  const stepEater = (subjectId: string, delta: 1 | -1) => {
    if (!shareGroup) return;
    setError(null);
    const next = Math.max(0, (halves[subjectId] ?? 0) + delta);
    setAssigned({ orgId: shareGroup.orgId, halves: { ...halves, [subjectId]: next } });
  };
  const openPanel = () => {
    setPanelOpen(true);
    window.requestAnimationFrame(() => document.getElementById("dish-pantry-search")?.focus());
  };

  // Cook again: dishes cooked before, as the name is typed (the most recent on an empty field).
  const typeahead = useTypeahead(name, "dish-name-suggestions");
  const recipes = useRecipes(typeahead.term, typeahead.open || typeahead.term === "");
  const freshRecipes = !recipes.isPlaceholderData && typeahead.term === fromBeforeTerm(name);
  const suggestions = typeahead.open ? shownSuggestions(recipes.data, name, freshRecipes) : [];
  const pickRecipe = (index: number) => {
    const recipe = suggestions[index];
    if (!recipe) return;
    const fill = recipeFill(recipe, { usable, groups });
    const merged = mergeRecipeLines(lines, recipeKeys.current, fill.lines);
    recipeKeys.current = merged.keys;
    setError(null);
    setShowProblem(false);
    setName(fill.name);
    setLines(merged.lines);
    setPending(fill.pending);
    setMissing(fill.missing);
    setPortionsHalf(fill.portionsHalf);
    setExtras(fill.extrasMinor);
    if (fill.share !== null) setPicked(fill.share);
    typeahead.close();
    // What it filled is next: the ingredients (on a phone, the keyboard goes down).
    window.requestAnimationFrame(() => ingredientsRef.current?.focus());
  };
  // "Not in a pantry · add it": "Bought it just now?" opens for that name.
  const buyMissing = (m: MissingIngredient) => {
    setBuy((cur) => ({ draft: missingDraft(m), seq: (cur?.seq ?? 0) + 1 }));
    setPanelOpen(true);
  };

  const submit = async () => {
    if (busy || waiting || blocked) return;
    if (problem) {
      setShowProblem(true);
      if (problem.field === "name") nameRef.current?.focus();
      else if (problem.field === "lines" && lines.length === 0) {
        if (window.matchMedia("(min-width: 900px)").matches) document.getElementById("dish-pantry-search")?.focus();
        else openPanel();
      }
      return;
    }
    setBusy(true);
    setError(null);
    const shares = assigning && roster ? sharesRequest(halves, roster, meId) : null;
    const groupName = shareGroup?.name ?? null;
    const r = await cookDish({
      // TM-9: how it is served; a portion is the default the worker assumes.
      request: { ...cookRequest(form), ...(servingWord !== "portion" ? { servingWord } : {}) },
      shares,
      idempotencyKey: idemKey.current,
      lines,
      text: (dish) => cookedText({ name: dish.name, share: effectiveShare, groupName, mode, totalMinor: dish.totalMinor, currency: dish.currency }),
    });
    if (!r.ok) {
      setBusy(false);
      // A refusal is stored against its key at the edge: the next try needs a new one.
      if (r.answered) idemKey.current = crypto.randomUUID();
      const short = r.refusal.short;
      if (short) setLines((cur) => withLeft(cur, short.itemId, short.qtyLeftMilli));
      setError(r.refusal.message);
      return;
    }
    idemKey.current = crypto.randomUUID();
    router.push(dishHref(r.dish.id));
  };

  const ctaDisabled = waiting || blocked;
  // The one main button, green like every other (SM-15; it was tomato, right above the + Add):
  // "Cook & post to Flat 4B" over "₹156.00 · 4 portions · ₹39.00 each".
  const cta = (className: string) => (
    <Button type="button" className={cn(MAIN_BUTTON, className)} disabled={ctaDisabled} loading={busy} onClick={() => void submit()}>
      <MainButtonLabel title={label} who={cost} />
    </Button>
  );
  const closePanel = () => {
    setPanelOpen(false);
    window.requestAnimationFrame(() => addRef.current?.focus());
  };
  const panel = (variant: "panel" | "sheet") => (
    <PantryPanel
      variant={variant}
      idPrefix="dish-pantry"
      dishLines={lines}
      currency={addCurrency}
      dishCurrency={currency}
      full={full}
      meId={meId}
      names={names}
      onAdd={addItem}
      onAddNew={addNew}
      buy={buy}
      newKey={() => `new:${(seq.current += 1)}`}
    />
  );
  const alertBox = (className: string) =>
    alert ? (
      <p role="alert" className={cn("rounded-xl bg-cp-expired-tint p-3 text-sm font-medium text-cp-expired", className)}>
        {alert}
      </p>
    ) : null;

  return (
    <div className="space-y-5 min-[900px]:grid min-[900px]:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] min-[900px]:grid-rows-[auto_auto_1fr] min-[900px]:gap-x-6 min-[900px]:gap-y-5 min-[900px]:space-y-0 min-[1200px]:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <header className="min-[900px]:sticky min-[900px]:top-0 min-[900px]:z-20 min-[900px]:col-span-2 min-[900px]:-mx-1 min-[900px]:-mt-4 min-[900px]:bg-background min-[900px]:px-1 min-[900px]:py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1">
            <BackButton />
            <h1 className="text-[26px] font-medium leading-tight tracking-tight">Cook</h1>
          </div>
          {cta("hidden w-auto min-w-72 min-[900px]:inline-flex")}
        </div>
        {alertBox("mt-3 hidden min-[900px]:block")}
      </header>

      {/* The dish: its name and what is in it. */}
      <div className="min-w-0 space-y-5 min-[900px]:col-start-2 min-[900px]:row-start-2">
        {linkNote ? <p className="rounded-xl bg-cp-soon-tint p-3 text-sm font-medium text-cp-soon">{linkNote}</p> : null}
        <div className="space-y-2">
          <div ref={nameFieldRef} className="space-y-2">
            <label htmlFor="dish-name" className="sr-only">
              Dish
            </label>
            {/* cookpool-masala TM-8: the dish's food icon beside its name. */}
            <div className="flex items-center gap-3">
            <FoodIcon name={foodIconFor(name || "pot")} size={36} tile={56} />
            <Input
              ref={nameRef}
              id="dish-name"
              value={name}
              {...typeahead.inputProps({
                count: suggestions.length,
                onPick: pickRecipe,
                onChange: (e) => {
                  setName(e.target.value);
                  setShowProblem(false);
                },
              })}
              maxLength={DISH_NAME_MAX + 20}
              placeholder="What are you making?"
              autoComplete="off"
              aria-invalid={showProblem && problem?.field === "name"}
              className="h-[56px] min-w-0 flex-1 rounded-[18px] border-transparent bg-card px-3.5 text-xl font-bold shadow-cp-card sm:h-[56px] sm:text-xl"
            />
            </div>
          </div>
          <SuggestionList
            id="dish-name-suggestions"
            label="Cooked before"
            views={suggestions.map(recipeSuggestion)}
            active={typeahead.active}
            onPick={pickRecipe}
            onHighlight={typeahead.highlight}
            fieldRef={nameFieldRef}
          />
        </div>

        <section aria-labelledby="dish-ingredients" className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="dish-ingredients" ref={ingredientsRef} tabIndex={-1} className="rounded text-[17px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Ingredients
            </h2>
            {/* From 1200px the table's own heading says it (no duplicates). */}
            {fromText ? <span className="text-[13px] text-muted-foreground min-[1200px]:hidden">{fromText}</span> : null}
          </div>
          {lines.length === 0 ? null : (
            <>
              {/* Cards on a phone and while the dish's column is narrow; the table from 1200px. */}
              <ul aria-label="In the dish" className="space-y-2 min-[1200px]:hidden">
                {views.map((v) => (
                  <LineCard
                    key={v.key}
                    view={v}
                    currency={currency}
                    onChange={(q, d) => setQty(v.key, q, d)}
                    onCount={(d) => stepCount(v.key, d)}
                    onSwitch={(side) => switchSide(v.key, side)}
                  />
                ))}
              </ul>
              <div className="hidden rounded-[22px] bg-card shadow-cp-card min-[1200px]:block">
                <LineTable
                  views={views}
                  currency={currency}
                  heading={
                    <>
                      In the dish{fromText ? <span className="font-normal text-muted-foreground"> · {fromText}</span> : null}
                    </>
                  }
                  onChange={setQty}
                  onCount={stepCount}
                  onSwitch={switchSide}
                />
              </div>
            </>
          )}
          {pending.length > 0 || missing.length > 0 ? (
            <ul aria-label="Not in the dish yet" className="space-y-2">
              {pending.map((p) => (
                <li key={p.key} className="flex min-h-11 items-center gap-3 rounded-[18px] bg-card px-3.5 py-2.5 shadow-cp-card">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{p.ingredient.name}</span>
                  <Skeleton className="h-4 w-16" aria-hidden />
                </li>
              ))}
              {missing.map((m) => (
                <li key={m.key}>
                  <button
                    type="button"
                    onClick={() => buyMissing(m)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-[18px] bg-cp-owe-tint px-3.5 py-2.5 text-left transition-colors hover:bg-cp-owe-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-foreground">{m.name}</span>
                      <span className="block text-xs font-normal text-cp-owe">Not in a pantry · add it</span>
                    </span>
                    <Plus className="h-5 w-5 shrink-0 text-cp-owe" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {wide ? null : (
            <button
              ref={addRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={panelOpen}
              onClick={openPanel}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-cp-accent-tint text-[15px] font-medium text-cp-accent-text transition-colors hover:bg-cp-accent-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-[900px]:hidden"
            >
              <Plus className="h-5 w-5" aria-hidden />
              Add from any pantry
            </button>
          )}
        </section>
      </div>

      {/* Take from any pantry: the left panel from 900px; on a phone, a sheet over the dish —
          its own one scroll, its title and × in place, nothing sticky over it (SM-15). */}
      {wide ? (
        <div id="dish-pantry" className="min-w-0 min-[900px]:sticky min-[900px]:top-32 min-[900px]:col-start-1 min-[900px]:row-span-2 min-[900px]:row-start-2 min-[900px]:self-start">
          {panel("panel")}
        </div>
      ) : (
        <Sheet open={panelOpen} onOpenChange={(open) => (open ? setPanelOpen(true) : closePanel())}>
          <SheetContent side="bottom" aria-describedby={undefined} className={cn(PICKER_SHEET, CLOSE_44)}>
            <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-cp-line" />
            <SheetTitle className="flex min-h-11 shrink-0 items-center pr-12 text-[22px] font-medium">Add from a pantry</SheetTitle>
            {panel("sheet")}
            <Button type="button" className={cn(K_BUTTON, "mb-[env(safe-area-inset-bottom)] h-12 w-full shrink-0 text-base font-medium")} onClick={closePanel}>
              {lines.length > 0 ? `Done · ${lines.length} in the dish` : "Done"}
            </Button>
          </SheetContent>
        </Sheet>
      )}

      {/* Extras, portions, who it is for and who ate. */}
      <div className="min-w-0 space-y-5 min-[900px]:col-start-2 min-[900px]:row-start-3">
        {/* TM-8: Cost · Makes · Each side by side, then Extras on its own row. */}
        <div data-dish-strip="" className="grid grid-cols-3 gap-2">
          <div className="rounded-[20px] bg-card p-3 text-center shadow-cp-card">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Cost</p>
            <p className="mt-0.5 text-lg font-extrabold tabular-nums">{formatMinor(totals.totalMinor, currency)}</p>
          </div>
          <div className="flex flex-col items-center rounded-[20px] bg-card px-1 py-2 shadow-cp-card">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Makes</p>
            <div className="flex items-center">
              <button type="button" aria-label="One portion fewer" disabled={!(portionsHalf > 2)} onClick={() => setPortionsHalf((p) => Math.max(2, p - 2))} className="grid h-9 w-9 place-items-center rounded-full text-xl font-bold text-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                −
              </button>
              <span className="min-w-[28px] text-center text-lg font-extrabold tabular-nums" aria-live="polite">
                {servingAmount(portionsHalf, serving)}
                <span className="sr-only"> {servingWordFor(portionsHalf, serving)}</span>
              </span>
              <button type="button" aria-label="One portion more" disabled={!(portionsHalf < MAX_PORTIONS * 2)} onClick={() => setPortionsHalf((p) => Math.min(MAX_PORTIONS * 2, p + 2))} className="grid h-9 w-9 place-items-center rounded-full text-xl font-bold text-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                +
              </button>
            </div>
          </div>
          <div className="rounded-[20px] bg-card p-3 text-center shadow-cp-card">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Each</p>
            <p className="mt-0.5 text-lg font-extrabold tabular-nums text-primary">{formatMinor(totals.perPortionMinor, currency)}</p>
          </div>
        </div>
        {/* TM-9: what a portion is — people claim any amount of it. */}
        <div className="flex items-center gap-2.5">
          <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted-foreground">Served by</span>
          <div role="radiogroup" aria-label="Served by" className="flex min-w-0 flex-1 gap-0.5 rounded-2xl bg-muted p-1">
            {SERVING_WORDS.map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={servingWord === w}
                onClick={() => setServingWord(w)}
                className={cn(
                  "h-9 min-w-0 flex-1 truncate rounded-xl text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  servingWord === w ? "bg-card text-foreground shadow-[0_2px_8px_rgba(0,0,0,.08)]" : "text-muted-foreground",
                )}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
        <ValueStepper
          label="Extras"
          hint="(gas, spices)"
          value={formatMinor(extrasMinor, currency)}
          lessLabel={`${formatMinor(EXTRAS_STEP_MINOR, currency)} less in extras`}
          moreLabel={`${formatMinor(EXTRAS_STEP_MINOR, currency)} more in extras`}
          canLess={extrasMinor > 0}
          canMore={extrasMinor + EXTRAS_STEP_MINOR <= MAX_MINOR}
          onLess={() => setExtras((x) => Math.max(0, x - EXTRAS_STEP_MINOR))}
          onMore={() => setExtras((x) => x + EXTRAS_STEP_MINOR)}
        />

        <SharePicker
          groups={groups}
          value={effectiveShare}
          choice={shown}
          currency={linesCurrency(lines)}
          loading={balances.loading}
          onChange={(key) => {
            setError(null);
            setPicked(key);
          }}
        />
        {balances.error ? (
          <p className="text-[13px] text-muted-foreground">
            Couldn&apos;t load your groups, so only &ldquo;Just me&rdquo; is offered.{" "}
            <button type="button" onClick={balances.reload} className="font-medium text-cp-accent-text underline-offset-2 hover:underline">
              Try again
            </button>
          </p>
        ) : null}

        {shareGroup ? (
          <SplitModeCards
            modes={SPLIT_MODES}
            value={mode}
            onChange={(m) => {
              setError(null);
              setMode(m);
            }}
          />
        ) : null}

        {assigning ? (
          members.error ? (
            <KCard className="flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm text-muted-foreground">Couldn&apos;t load who&apos;s in {shareGroup?.name}. {members.error.message}</p>
              <Button variant="ghost" className={K_BUTTON_QUIET} onClick={members.reload}>
                Try again
              </Button>
            </KCard>
          ) : (
            <>
              {/* TM-8: who ate is a row; the list (a big group's too) opens in a sheet. */}
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setEatersOpen(true)}
                className="flex min-h-[64px] w-full items-center gap-3 rounded-[22px] bg-card px-4 text-left shadow-cp-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">Who ate how much</span>
                  <span className={cn("block truncate text-base font-bold tabular-nums", eaters?.over ? "text-cp-owe" : "")}>
                    {eaters ? `${eaters.rows.filter((r) => r.half > 0).length} people · ${portionsText(eaters.claimedHalf)} of ${portionsText(portionsHalf)}` : "Loading who's in…"}
                  </span>
                </span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
              </button>
              <Sheet open={eatersOpen} onOpenChange={setEatersOpen}>
                <SheetContent side="bottom" aria-describedby={undefined} className={cn(PICKER_SHEET, CLOSE_44)}>
                  <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-cp-line" />
                  <SheetTitle className="flex min-h-11 shrink-0 items-center pr-12 text-[22px] font-bold">Who ate</SheetTitle>
                  <div className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-3">
                    <EaterList
                      view={eaters ?? { rows: [], claimedHalf: 0, unclaimedHalf: 0, unclaimedMinor: 0, over: false }}
                      currency={currency}
                      loading={eaters === null}
                      onStep={stepEater}
                    />
                  </div>
                  <Button type="button" className={cn(K_BUTTON, "mb-[env(safe-area-inset-bottom)] h-12 w-full shrink-0 text-base font-bold")} onClick={() => setEatersOpen(false)}>
                    Done
                  </Button>
                </SheetContent>
              </Sheet>
            </>
          )
        ) : null}

        {alertBox("min-[900px]:hidden")}
      </div>

      {/* Phones: the button stays above the tab bar, however long the dish. */}
      <div data-toast-above="" className="sticky bottom-[var(--cp-bottom-bar,calc(env(safe-area-inset-bottom)+5.75rem))] z-30 min-[900px]:hidden">
        {cta("shadow-cp-nav")}
      </div>
    </div>
  );
}

// The picker sheet: tall enough to list plenty, its title and × never scroll away (only the list does).
const PICKER_SHEET = cn(
  "mx-auto h-[88dvh] max-w-xl gap-0 overflow-hidden rounded-t-[28px] border-x-0 bg-background px-4 pb-3 pt-2.5 shadow-2xl focus:outline-none",
);
