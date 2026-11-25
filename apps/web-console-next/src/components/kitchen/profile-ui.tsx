"use client";

import * as React from "react";
import Link from "./link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { PersonViewResponse, RecipeSummary } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { usePathParam } from "@/lib/page-param";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGroups, useProfile } from "./data";
import { KCard, K_BUTTON, K_BUTTON_QUIET, K_CARD, K_ROWS, K_SECTION } from "./kit";
import { useBack } from "./back-ui";
import { Face } from "./faces-ui";
import { useMemberNames, usePerson } from "./people-data";
import { firstName, personName } from "./people";
import { personSettleRows, personWhyRows } from "./money-page";
import { useMyDishes } from "./cooks-data";
import {
  PROFILE_DISH_DAYS,
  cookCount,
  cookCountText,
  recentCooks,
  sharedGroupsLine,
  type CookRow,
} from "./cooks";
import { PersonSkeleton, safeDecode } from "./person-ui";
import { BalanceHeader, BalanceSection, WhyCard } from "./money-group-ui";
import { pressIn, usePrefetchKitchen } from "./prefetch";
import { usePrefetchRecipe } from "./recipes-data";
import { recipeStats } from "./cook-hub";
import { PersonRecipesView, SaveCopyChip, Segmented } from "./cook-hub-views";
import { personHref, personListFrom, personRecipeRows, type PersonList, type PersonRecipeRow } from "./explore";
import { usePersonRecipes, useSaveCopy } from "./recipe-travel-data";

/**
 * Your page and a person's in the new frame (cookpool-recipes RC-2, design
 * §1.4, the canvas's `Profile`). Both read your dishes and your groups' —
 * the one read the app already has — for the cooks they show.
 *
 * - **Your recipes and cooks** (`/you/cooks`, You's Account row since
 *   cookpool-revamp RV-6; it was `/you` itself): the groups you are in;
 *   Cooks, Recipes, Saved by and Groups; "Cooks a week" over the last 8
 *   weeks; then Recipes | Cooks (RC-5): your recipes, each with who can see
 *   it, or your recent cooks — the choice kept in the address
 *   (`?list=cooks`). Your @handle, Followers and Following moved to Name and
 *   handle (`/you/settings`).
 * - **A person** (`/people/[id]`): their face and name, "In Flat 4B with you";
 *   what is between you two ("You get back ₹40.00") with Settle up; Cooks,
 *   Recipes and Saved by; Recipes | Cooks (RC-8; `?list=cooks`) — the
 *   recipes of theirs you may see, each with Save, or their recent cooks in
 *   the groups you share; and the Why, open, under its heading.
 */

// ── You ───────────────────────────────────────────────────────────

function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <div className={cn(K_CARD, "flex flex-col-reverse px-4 py-3")}>
      <dt className="text-[13px] font-normal text-muted-foreground">{label}</dt>
      <dd className="text-[26px] font-medium leading-tight tracking-tight tabular-nums">
        {value === null ? <Skeleton className="my-1 h-7 w-12" /> : value}
      </dd>
    </div>
  );
}



/** A person's Recipes | Cooks (RC-8), as You's: the choice stays in the address. */
function PersonListSwitch({ subjectId, list }: { subjectId: string; list: PersonList }) {
  const router = useRouter();
  return (
    <Segmented
      label="Show"
      large
      value={list}
      onChange={(next) => {
        if (next !== list) router.replace(personHref(subjectId, next), { scroll: false });
      }}
      options={[
        { id: "recipes", label: "Recipes" },
        { id: "cooks", label: "Cooks" },
      ]}
    />
  );
}

/** Save on one of their recipes: your own copy, Saved once you have it. */
function PersonRecipeSave({ row, recipe }: { row: PersonRecipeRow; recipe: RecipeSummary }) {
  const copy = useSaveCopy(recipe);
  return <SaveCopyChip name={row.name} savedId={copy.savedId} saving={copy.saving} onSave={copy.save} />;
}

/** A list of cooks, newest first: each opens its dish. */
function CookList({
  title,
  hideTitle = false,
  rows,
  loading,
  empty,
}: {
  title: string;
  /** Named for screen readers only (You's Recipes | Cooks already says it). */
  hideTitle?: boolean;
  rows: readonly CookRow[];
  loading: boolean;
  empty: string;
}) {
  const id = React.useId();
  const prefetch = usePrefetchKitchen();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-2">
      <h2 id={id} className={cn(K_SECTION, hideTitle && "sr-only")}>
        {title}
      </h2>
      {loading ? (
        <div className={K_ROWS} aria-hidden>
          <Skeleton className="h-16 w-full rounded-none" />
          <Skeleton className="h-16 w-full rounded-none" />
        </div>
      ) : rows.length === 0 ? (
        <p className={cn(K_CARD, "flex min-h-14 items-center px-4 text-sm text-muted-foreground")}>{empty}</p>
      ) : (
        <ul className={K_ROWS}>
          {rows.map((row) => (
            <li key={row.dishId}>
              <Link
                {...pressIn(() => prefetch.dish(row.dishId, null))}
                href={row.href}
                className="flex min-h-16 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{row.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {row.where} · {row.when}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-normal tabular-nums text-muted-foreground">{row.portions}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── A person ──────────────────────────────────────────────────────

export function NewPerson() {
  const subjectId = safeDecode(usePathParam("/people/:subjectId", "subjectId"));
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const person = usePerson(subjectId);

  return (
    <div className="space-y-4">
      {person.loading || profile.loading ? (
        <PersonSkeleton />
      ) : person.error?.code === "not_found" ? (
        <KCard className="flex flex-col items-center px-6 py-10 text-center">
          <h1 className={K_SECTION}>
            {myId && subjectId === myId ? "That's you" : "You don't share a group with them"}
          </h1>
          <Button asChild className={cn(K_BUTTON, "mt-4")}>
            <Link href={myId && subjectId === myId ? "/you" : "/money"}>{myId && subjectId === myId ? "Your page" : "Money"}</Link>
          </Button>
        </KCard>
      ) : person.error || !person.data ? (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load this person.</p>
          <Button variant="ghost" className={K_BUTTON_QUIET} onClick={person.reload}>
            Try again
          </Button>
        </KCard>
      ) : (
        <PersonProfile view={person.data} myId={myId} />
      )}
    </div>
  );
}

function PersonProfile({ view, myId }: { view: PersonViewResponse; myId: string | null }) {
  // Their own name from their read, so their face has its initials before the cross-group read answers.
  const own = React.useMemo(() => [{ subjectId: view.subjectId, displayName: view.displayName }], [view.subjectId, view.displayName]);
  const names = useMemberNames(own);
  const groups = useGroups();
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const [now] = React.useState(() => new Date());
  const back = useBack();
  const name = personName(view);
  const first = firstName(view);
  // The balance and its why from your view (the approved board RvMoneyGroup): Settle up lists who pays
  // whom per group, each Pay going to the one settle path (`/money/settle`), each "pays you" with Remind.
  const pays = React.useMemo(() => personSettleRows({ ...view, displayName: name }), [view, name]);
  const nets = React.useMemo(() => {
    const open = view.totals.filter((t) => t.netMinor !== 0);
    return (open.length > 0 ? open : view.totals.slice(0, 1)).map((t) => ({ currency: t.currency, minor: t.netMinor }));
  }, [view.totals]);
  const why = React.useMemo(() => personWhyRows(view, now), [view, now]);
  // Money is open between you only in groups you view: nothing to settle here.
  const viewOnly = pays.length === 0 && view.groups.some((g) => g.planMinor !== 0);
  const shared = React.useMemo(() => new Set(view.groups.map((g) => g.orgId)), [view.groups]);
  const groupNames = React.useMemo(
    () => new Map([...(groups.data ?? []).map((g) => [g.id, g.name] as const), ...view.groups.map((g) => [g.orgId, g.name] as const)]),
    [groups.data, view.groups],
  );
  const cooks = React.useMemo(
    () => recentCooks(dishes.dishes, view.subjectId, { groupNames, now, inGroups: shared }),
    [dishes.dishes, view.subjectId, groupNames, now, shared],
  );
  // Their cooks in the groups you share, as the list shows them.
  const cookTotal = React.useMemo(
    () => cookCount(dishes.dishes.filter((d) => !!d.orgId && shared.has(d.orgId)), view.subjectId),
    [dishes.dishes, shared, view.subjectId],
  );
  const theirRecipes = usePersonRecipes(view.subjectId);
  const recipeList = theirRecipes.data?.recipes ?? null;
  const stats = recipeList ? recipeStats(recipeList) : null;
  const recipeRows = React.useMemo(() => (recipeList ? personRecipeRows(recipeList) : []), [recipeList]);
  const byId = React.useMemo(() => new Map((recipeList ?? []).map((r) => [r.id, r] as const)), [recipeList]);
  const searchParams = useSearchParams();
  const list = personListFrom(searchParams?.get("list"));
  const prefetchRecipe = usePrefetchRecipe();

  return (
    <div className="space-y-[22px] min-[900px]:max-w-2xl">
      <BalanceHeader
        onBack={back}
        badge={<Face subjectId={view.subjectId} meId={myId} names={names} className="h-[42px] w-[42px] text-sm font-medium" />}
        name={name}
        sub={sharedGroupsLine(view.groups)}
      />
      <BalanceSection nets={nets} pays={pays} back={`/people/${encodeURIComponent(view.subjectId)}`} viewOnly={viewOnly} />
      <WhyCard rows={why} empty={`Nothing between you and ${first} yet`} />

      <div className="min-w-0 space-y-5">
          <div className="space-y-3">
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Cooks" value={dishes.loading ? null : cookCountText(cookTotal, dishes.complete)} />
              <Stat label="Recipes" value={theirRecipes.loading ? null : stats ? String(stats.recipes) : "–"} />
              <Stat label="Saved by" value={theirRecipes.loading ? null : stats ? String(stats.savedBy) : "–"} />
            </dl>
            <PersonListSwitch subjectId={view.subjectId} list={list} />
            {list === "recipes" ? (
              <PersonRecipesView
                rows={recipeRows}
                loading={theirRecipes.loading}
                failed={!!theirRecipes.error && !theirRecipes.data}
                onReload={theirRecipes.reload}
                prefetch={prefetchRecipe}
                renderSave={(row) => {
                  const recipe = byId.get(row.id);
                  return recipe ? <PersonRecipeSave row={row} recipe={recipe} /> : null;
                }}
              />
            ) : dishes.failed ? (
              <KCard className="flex flex-wrap items-center justify-between gap-3 p-4">
                <p className="text-sm text-muted-foreground">Couldn&apos;t load {first}&apos;s cooks.</p>
                <Button variant="ghost" className={K_BUTTON_QUIET} onClick={dishes.reload}>
                  Try again
                </Button>
              </KCard>
            ) : (
              <CookList title={`${first}'s cooks`} hideTitle rows={cooks} loading={dishes.loading} empty="No cooks in your groups yet" />
            )}
          </div>
      </div>
    </div>
  );
}
