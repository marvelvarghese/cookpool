"use client";

import * as React from "react";
import Link from "./link";
import { useRouter, useSearchParams } from "next/navigation";
import type { PersonViewResponse, RecipeSummary } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { usePathParam } from "@/lib/page-param";
import { Skeleton } from "@/components/ui/skeleton";
import { useGroups, useProfile } from "./data";
import { CV_CARD_FOOT, CV_HEADING, CV_LINE, CanvasLineBody, CanvasLineTile, CanvasNote, CanvasPushedHeader, CanvasRowsCard, CanvasRowsList, CanvasSegmented, cvRowButton } from "../canvas/kit";
import { foodIconFor } from "./food-icons";
import { useBack } from "./back-ui";
import { Face } from "./faces-ui";
import { useMemberNames, usePerson } from "./people-data";
import { firstName, personName } from "./people";
import { balanceLabel, personSettleRows, personWhyRows, signedWhole, type MoneyWhyRow } from "./money-page";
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
import { pressIn, usePrefetchKitchen } from "./prefetch";
import { usePrefetchRecipe } from "./recipes-data";
import { recipeStats } from "./cook-hub";
import { PersonRecipesView, SaveCopyChip } from "./cook-hub-views";
import { personHref, personListFrom, personRecipeRows, type PersonList, type PersonRecipeRow } from "./explore";
import { usePersonRecipes, useSaveCopy } from "./recipe-travel-data";

/**
 * A person's page in the new frame (`/people/[id]`; cookpool-recipes RC-2,
 * RC-8; on the canvas kit since cookpool-canvas CV-17 — the Main board's
 * person page is Money's, which has no place for their cooks and recipes, so
 * the nearest: the Inbox board's pushed header, Money's balance card and
 * segmented switch, the rows cards). Their face and name, "In Flat 4B with
 * you"; what is between you two with Settle up (Money's person page, where
 * Record a payment and Remind are); the Why; Cooks, Recipes and Saved by;
 * Recipes | Cooks (`?list=cooks`) — the recipes of theirs you may see, each
 * with Save, or their recent cooks in the groups you share.
 */

// ── Parts ─────────────────────────────────────────────────────

/** One of the three numbers: a white card (radius 22), the figure (24, 800) over its label (12, 600). */
function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col-reverse rounded-[22px] bg-card px-4 py-3">
      <dt className="text-[12px] font-semibold text-muted-foreground">{label}</dt>
      <dd className="cv-num text-[24px] font-extrabold leading-tight">{value === null ? <Skeleton className="my-1 h-7 w-12" /> : value}</dd>
    </div>
  );
}

/** A person's Recipes | Cooks (RC-8), Money's segmented switch: the choice stays in the address. */
function PersonListSwitch({ subjectId, list }: { subjectId: string; list: PersonList }) {
  const router = useRouter();
  return (
    <CanvasSegmented
      label="Show"
      value={list}
      onChange={(next) => {
        if (next !== list) router.replace(personHref(subjectId, next), { scroll: false });
      }}
      options={[
        { value: "recipes", label: "Recipes" },
        { value: "cooks", label: "Cooks" },
      ]}
    />
  );
}

/** Save on one of their recipes: your own copy, Saved once you have it. */
function PersonRecipeSave({ row, recipe }: { row: PersonRecipeRow; recipe: RecipeSummary }) {
  const copy = useSaveCopy(recipe);
  return <SaveCopyChip name={row.name} savedId={copy.savedId} saving={copy.saving} onSave={copy.save} />;
}

/** A list of cooks, newest first, as a rows card: each opens its dish. */
function CookList({
  title,
  hideTitle = false,
  rows,
  loading,
  empty,
}: {
  title: string;
  /** Named for screen readers only (Recipes | Cooks already says it). */
  hideTitle?: boolean;
  rows: readonly CookRow[];
  loading: boolean;
  empty: string;
}) {
  const id = React.useId();
  const prefetch = usePrefetchKitchen();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <h2 id={id} className={cn(CV_HEADING, hideTitle && "sr-only")}>
        {title}
      </h2>
      {loading ? (
        <div className="overflow-hidden rounded-[22px] bg-card" aria-hidden>
          <Skeleton className="h-[62px] w-full rounded-none" />
          <Skeleton className="h-[62px] w-full rounded-none" />
        </div>
      ) : rows.length === 0 ? (
        <CanvasNote>{empty}</CanvasNote>
      ) : (
        <CanvasRowsList>
          {rows.map((row) => (
            <li key={row.dishId}>
              <Link {...pressIn(() => prefetch.dish(row.dishId, null))} href={row.href} className={cn("cv-press", CV_LINE, FOCUS)}>
                <CanvasLineBody leading={<CanvasLineTile icon={foodIconFor(row.name)} />} title={row.name} sub={`${row.where} · ${row.when}`} amount={row.portions} />
              </Link>
            </li>
          ))}
        </CanvasRowsList>
      )}
    </section>
  );
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// ── A person ──────────────────────────────────────────────────────

export function NewPerson() {
  const subjectId = safeDecode(usePathParam("/people/:subjectId", "subjectId"));
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const person = usePerson(subjectId);

  return (
    <div data-person="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-4">
      {person.loading || profile.loading ? (
        <PersonSkeleton />
      ) : person.error?.code === "not_found" ? (
        <section className="flex flex-col items-center gap-4 rounded-[22px] bg-card px-6 py-10 text-center">
          <h1 className={CV_HEADING}>{myId && subjectId === myId ? "That's you" : "You don't share a group with them"}</h1>
          <Link href={myId && subjectId === myId ? "/you" : "/money"} className={cvRowButton(true)}>
            {myId && subjectId === myId ? "Your page" : "Money"}
          </Link>
        </section>
      ) : person.error || !person.data ? (
        <CanvasNote action={<button type="button" className={cvRowButton(false)} onClick={person.reload}>Try again</button>}>Couldn&apos;t load this person.</CanvasNote>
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

  const moneyHref = `/money/people/${encodeURIComponent(view.subjectId)}`;
  return (
    <>
      <CanvasPushedHeader
        onBack={back}
        title={
          <span className="flex min-w-0 items-center gap-2.5">
            <Face subjectId={view.subjectId} meId={myId} names={names} className="h-9 w-9 shrink-0 text-[13px] font-extrabold" />
            <span className="truncate">{name}</span>
          </span>
        }
      />
      <p className="-mt-3 ml-14 truncate text-[12px] font-semibold text-muted-foreground">{sharedGroupsLine(view.groups)}</p>

      <section aria-label="Balance" className="flex flex-col gap-3.5 rounded-[24px] bg-card px-[18px] pb-[18px] pt-[22px]">
        <div className={cn("grid w-full gap-4", nets.length > 1 && "grid-cols-2")}>
          {(nets.length > 0 ? nets : [{ currency: "INR", minor: 0 }]).map((n) => (
            <p key={n.currency} className="flex min-w-0 flex-col items-center gap-2 text-center">
              <span className="text-[13px] font-bold text-muted-foreground">{balanceLabel(n.minor)}</span>
              <span className={cn("cv-num max-w-full truncate font-extrabold leading-none tracking-[-0.03em]", nets.length > 1 ? "text-[34px]" : "text-[44px]", toneClass(n.minor))}>
                {signedWhole(n.minor, n.currency)}
              </span>
            </p>
          ))}
        </div>
        {pays.length > 0 ? (
          <Link href={moneyHref} className="cv-press flex h-[54px] w-full items-center justify-center rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground">
            Settle up
          </Link>
        ) : viewOnly ? (
          <p className="text-center text-[13px] font-semibold text-muted-foreground">View only</p>
        ) : null}
      </section>

      <WhyList rows={why} empty={`Nothing between you and ${first} yet`} />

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
        <CanvasNote action={<button type="button" className={cvRowButton(false)} onClick={dishes.reload}>Try again</button>}>Couldn&apos;t load {first}&apos;s cooks.</CanvasNote>
      ) : (
        <CookList title={`${first}'s cooks`} hideTitle rows={cooks} loading={dishes.loading} empty="No cooks in your groups yet" />
      )}
    </>
  );
}

const toneClass = (minor: number) => (minor > 0 ? "text-[hsl(var(--cp-owed))]" : minor < 0 ? "text-[hsl(var(--cp-owe))]" : "text-foreground");
const WHY_ROWS = 4;

/** Why: what is between you, newest first, as a rows card; four, then See all in its foot. */
function WhyList({ rows, empty }: { rows: readonly MoneyWhyRow[]; empty: string }) {
  const [all, setAll] = React.useState(false);
  const shown = all ? rows : rows.slice(0, WHY_ROWS);
  return (
    <section aria-labelledby="person-why" className="flex flex-col gap-2">
      <h2 id="person-why" className={CV_HEADING}>
        Why
      </h2>
      {rows.length === 0 ? (
        <CanvasNote>{empty}</CanvasNote>
      ) : (
        <CanvasRowsCard
          footer={
            rows.length > WHY_ROWS ? (
              <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={CV_CARD_FOOT}>
                {all ? "Show less" : "See all"}
              </button>
            ) : null
          }
        >
          <ul className="[&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
            {shown.map((r) => (
              <li key={r.id} className={CV_LINE}>
                <CanvasLineBody
                  leading={<CanvasLineTile initial={r.kind === "paid" ? "₹" : r.title} />}
                  title={r.title}
                  sub={r.fact}
                  amount={signedWhole(r.minor, r.currency)}
                  tone={r.minor > 0 ? "get" : r.minor < 0 ? "owe" : "plain"}
                  struck={r.reversed}
                />
              </li>
            ))}
          </ul>
        </CanvasRowsCard>
      )}
    </section>
  );
}
