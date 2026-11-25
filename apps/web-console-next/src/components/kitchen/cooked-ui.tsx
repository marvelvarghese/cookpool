"use client";

import * as React from "react";
import Link from "./link";
import { Check, ChevronRight, Megaphone, ReceiptText, Share, UsersRound } from "lucide-react";
import type { KitchenDish, MyGroupBalance } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { Button } from "@/components/ui/button";
import { CanvasFootBar, CanvasNarrow, CanvasPage, CanvasPanel, cvBarButton, cvRowButton } from "../canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { useMemberNames, useMyBalances } from "./people-data";
import { useMembersOf } from "./pantry-data";
import { SharePicker } from "./dish-maker-ui";
import { shareChoice } from "./dish-maker";
import { mainAmountMilli, mainLineOf } from "./recipes";
import { useRecipe } from "./recipes-data";
import { postHref } from "./community";
import { WhoAteList } from "./cook-session-ui";
import { useCookedSeed, useSplitDish } from "./cooked-data";
import {
  COOKED_TITLE,
  cookedActions,
  cookedDoneLabel,
  cookedView,
  splitButton,
  splitEaters,
  splitGroups,
  splitLeftText,
  splitStartingHalves,
  suggestSplitGroup,
  type CookedAction,
} from "./cooked";

/**
 * Cooked! (cookpool-community CM-9; revamped in RV-4, the canvas's
 * `RvCooked`): where both cook-session paths end in the new frame — the dish
 * page at `?cooked=1`. ✓, the dish's name, "₹124 · 4 portions"; then
 * Split with a group (the one main button) and Post to Community (quiet),
 * each a ✓ row once done — Posted with Undo (RV-16: the post is deleted, and
 * its own toast can put it back) — and Done.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function CookedScreen({
  dish,
  postId,
  groupName,
  groupNames,
  onPost,
  onSplit,
  onDone,
  onUnpost,
}: {
  dish: KitchenDish;
  postId: string | null;
  groupName: string | null;
  groupNames: ReadonlyMap<string, string>;
  onPost: () => void;
  onSplit: () => void;
  onDone: () => void;
  /** Undo on the Posted row: the post goes. */
  onUnpost?: (() => void) | undefined;
}) {
  const seed = useCookedSeed(dish.id);
  const recipe = useRecipe(dish.recipeId ?? null);
  const r = recipe.data?.recipe ?? null;
  const main = r && dish.recipeFactorMilli ? mainLineOf(r) : null;
  const view = cookedView(dish, {
    main: main && dish.recipeFactorMilli ? { qtyMilli: mainAmountMilli(main, dish.recipeFactorMilli), unit: main.unit } : null,
    seed,
    groupNames,
  });
  const actions = cookedActions({ postId, orgId: dish.orgId, groupName });
  const split = actions.find((a) => a.id === "split")!;
  const post = actions.find((a) => a.id === "post")!;

  return (
    <CanvasNarrow>
    <CanvasPage label={COOKED_TITLE}>
      <div data-cv="cooked" className="flex flex-col items-center gap-3 rounded-b-[32px] bg-card px-5 pb-7 pt-14 text-center">
        <span className="relative">
          <FoodIcon name={foodIconFor(dish.name)} tile={72} size={46} />
          <span aria-hidden className="cv-bump absolute -bottom-1.5 -right-1.5 grid h-8 w-8 place-items-center rounded-full bg-cp-owed text-card shadow-[0_0_0_3px_hsl(var(--card))]">
            <Check className="h-[18px] w-[18px]" strokeWidth={3} />
          </span>
        </span>
        <h1 className="break-words text-[24px] font-extrabold leading-tight">
          <span className="sr-only">{COOKED_TITLE} </span>
          {dish.name}
        </h1>
        <p className="cv-num text-[13px] font-semibold text-muted-foreground">{view.fact}</p>
      </div>

      <div className="flex-1" />

      <CanvasFootBar stack>
        {split.done ? (
          <DoneRow text={groupName ? `Split with ${groupName}` : "Split"} />
        ) : (
          <button type="button" onClick={onSplit} data-dish={dish.id} className={cvBarButton(true)}>
            <UsersRound className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            {split.title}
          </button>
        )}
        {post.done && postId ? (
          <DoneRow text="Posted to Community" href={postHref(postId)} onUndo={onUnpost} />
        ) : (
          <button type="button" onClick={onPost} data-dish={dish.id} className={cvBarButton(false)}>
            <Share className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            {post.title}
          </button>
        )}
        <button type="button" onClick={onDone} className="cv-press h-12 text-[15px] font-extrabold text-muted-foreground">
          {cookedDoneLabel(actions)}
        </button>
      </CanvasFootBar>
    </CanvasPage>
    </CanvasNarrow>
  );
}

/**
 * A next step once done (RV-16): ✓ and its words on a white card — the words
 * opening the post when there is one — and Undo at the end when it can be
 * taken back.
 */
function DoneRow({ text, href, onUndo }: { text: string; href?: string; onUndo?: (() => void) | undefined }) {
  const words = <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{text}</span>;
  return (
    <div className="flex h-14 items-center gap-3 rounded-[18px] bg-card pl-4 pr-2">
      <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cp-owed-tint text-cp-owed">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
      {href ? (
        <Link href={href} className={cn("flex min-h-11 min-w-0 flex-1 items-center rounded-lg text-foreground", FOCUS)}>
          {words}
        </Link>
      ) : (
        words
      )}
      {onUndo ? (
        <button type="button" onClick={onUndo} className={cvRowButton(false)}>
          Undo
        </button>
      ) : href ? (
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      ) : null}
    </div>
  );
}

/**
 * The two next steps as cards: one not done opens its sheet; one done reads
 * "Posted ✓" / "Flat 4B ✓" and opens the post, or the dish's Who had some.
 */
export function NextActionList({
  actions,
  postId,
  dishId,
  onPost,
  onSplit,
  splitDoneHref,
}: {
  actions: readonly CookedAction[];
  postId: string | null;
  dishId: string;
  onPost: () => void;
  onSplit: () => void;
  /** Where a done Split goes (the dish page); none on the dish page itself. */
  splitDoneHref?: string;
}) {
  return (
    <ul className="flex flex-col gap-2.5">
      {actions.map((a) => {
        const body = <ActionCardBody action={a} />;
        const cls = cn(
          "flex min-h-[76px] w-full items-center gap-3 rounded-[20px] px-3.5 py-3 text-left transition-colors",
          FOCUS,
          a.done ? "bg-cp-accent-tint" : "bg-card shadow-cp-card hover:bg-accent",
        );
        let el: React.ReactNode;
        if (a.done && a.id === "post" && postId) {
          el = (
            <Link href={postHref(postId)} className={cls}>
              {body}
            </Link>
          );
        } else if (a.done && a.id === "split") {
          el = splitDoneHref ? (
            <Link href={splitDoneHref} className={cls}>
              {body}
            </Link>
          ) : (
            <div className={cls}>{body}</div>
          );
        } else {
          el = (
            <button type="button" onClick={a.id === "post" ? onPost : onSplit} className={cls} data-dish={dishId}>
              {body}
            </button>
          );
        }
        return <li key={a.id}>{el}</li>;
      })}
    </ul>
  );
}

function ActionCardBody({ action }: { action: CookedAction }) {
  const Icon = action.id === "post" ? Megaphone : ReceiptText;
  return (
    <>
      <span aria-hidden className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[14px]", action.id === "post" ? "bg-cp-tomato-tint text-cp-cook" : "bg-cp-owed-tint text-cp-owed")}>
        <Icon className="h-[22px] w-[22px]" strokeWidth={2.1} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[17px] font-medium">{action.title}</span>
        <span className="text-[13px] font-normal text-muted-foreground">{action.sub}</span>
      </span>
      {action.done ? (
        <span className="shrink-0 text-[15px] font-medium text-cp-accent-text">{action.doneText}</span>
      ) : (
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
    </>
  );
}

const NO_GROUPS: readonly MyGroupBalance[] = [];

/**
 * Split with a group: Who ate for this dish. The group (the one whose items
 * it used most, else the one suggested, else the one opened last; groups in
 * another currency can't be picked), the group's people with ½ steppers over
 * the dish's servings (you at one), what is left for claims, and "Split with
 * Flat 4B". Splitting is `splitDish`, then the shares; the dish page then
 * shows it as any open group dish.
 */
export function SplitSheet({
  dish,
  meId,
  hint,
  onClose,
  onSplit,
}: {
  dish: KitchenDish;
  meId: string;
  /** A group asked for (Home's reminder). */
  hint: string | null;
  onClose: () => void;
  onSplit: (dish: KitchenDish) => void;
}) {
  const balances = useMyBalances();
  const all = balances.data?.groups ?? NO_GROUPS;
  const recentSlugs = useRecentGroupSlugs();
  const usable = splitGroups(all, dish.currency);
  const suggested = suggestSplitGroup(dish, all, { hint, recentSlugs });
  const [picked, setPicked] = React.useState<string | null>(null);
  const orgId = picked ?? suggested;
  const group = orgId ? (usable.find((g) => g.orgId === orgId) ?? null) : null;
  const members = useMembersOf(group?.orgId ?? null);
  const names = useMemberNames(members.data);
  const roster = React.useMemo(() => (members.data ? members.data.map((m) => m.subjectId) : null), [members.data]);
  const [halves, setHalves] = React.useState<Record<string, number>>(() => splitStartingHalves(meId, dish.portionsHalf));
  const eaten = React.useMemo(() => {
    if (!roster) return halves;
    const keep = new Set([meId, ...roster]);
    return Object.fromEntries(Object.entries(halves).filter(([id]) => keep.has(id)));
  }, [halves, roster, meId]);
  const view = roster ? splitEaters({ dish, roster, meId, halves: eaten, names }) : null;
  const left = view ? splitLeftText(view, group?.name ?? null) : null;
  const button = splitButton(group?.name ?? null, dish);
  const split = useSplitDish();
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const waiting = group !== null && roster === null && !members.error;

  const go = async () => {
    if (!group || !roster || busy) return;
    setProblem(null);
    setBusy(true);
    const out = await split(dish, { orgId: group.orgId, groupName: group.name, halves: eaten, roster, meId });
    setBusy(false);
    if (!out.ok) {
      setProblem(out.message);
      return;
    }
    onSplit(out.dish);
  };

  return (
    <CanvasPanel open onClose={onClose} title="Who ate?" height="86%">
      <div className="flex min-h-full flex-col gap-4">
        <div className="flex flex-col gap-4">
          {!balances.loading && usable.length === 0 ? (
            <div className="flex flex-col gap-2 rounded-[24px] bg-card p-4">
              <p className="text-[15px] font-extrabold">No group to split it with</p>
              <p className="text-[13px] font-semibold text-muted-foreground">You need a group you cook in that counts in {dish.currency}.</p>
              <Link href="/groups" className={cn(cvRowButton(false), "self-start")}>
                Your groups
              </Link>
            </div>
          ) : (
            <>
              <SharePicker
                title="Split with"
                groups={usable}
                value={orgId ?? ""}
                choice={shareChoice(orgId ?? "", usable)}
                currency={dish.currency}
                loading={balances.loading}
                groupsOnly
                onChange={(to) => {
                  setProblem(null);
                  setPicked(to);
                }}
              />
              {members.error ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-card p-4">
                  <p className="text-[13px] font-semibold text-muted-foreground">Couldn&apos;t load who&apos;s in {group?.name ?? "the group"}. {members.error.message}</p>
                  <button type="button" className={cvRowButton(false)} onClick={members.reload}>
                    Try again
                  </button>
                </div>
              ) : group ? (
                <WhoAteList
                  rows={view?.rows.map((r) => ({ ...r, lessLabel: `Half a portion less for ${r.label}`, moreLabel: `Half a portion more for ${r.label}` })) ?? []}
                  meId={meId}
                  names={names}
                  currency={dish.currency}
                  loading={view === null}
                  onStep={(id, d) => setHalves((h) => ({ ...h, [id]: Math.max(0, (h[id] ?? 0) + d) }))}
                />
              ) : null}
              {left ? <p className="cv-num px-1 text-[13px] font-semibold text-muted-foreground">{left}</p> : null}
            </>
          )}
          {problem ? (
            <p role="alert" className="rounded-[22px] bg-cp-expired-tint px-4 py-3 text-[13px] font-bold text-cp-expired">
              {problem}
            </p>
          ) : null}
        </div>
        <div className="sticky bottom-0 mt-auto flex flex-col gap-1 bg-background pt-2">
          <Button
            type="button"
            className={cvBarButton(true)}
            loading={busy}
            disabled={!group || waiting || members.error !== null || view === null || view.over}
            onClick={() => void go()}
          >
            {button.title}
          </Button>
          {button.sub ? <p className="cv-num text-center text-[12px] font-semibold text-muted-foreground">{button.sub}</p> : null}
        </div>
      </div>
    </CanvasPanel>
  );
}
