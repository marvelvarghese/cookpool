"use client";

import * as React from "react";
import Link from "./link";
import { Check, ChevronRight, Megaphone, ReceiptText, Share } from "lucide-react";
import type { KitchenDish } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { CanvasFootBar, CanvasPage, cvBarButton, cvRowButton } from "../canvas/kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor } from "./food-icons";
import { mainAmountMilli, mainLineOf } from "./recipes";
import { useRecipe } from "./recipes-data";
import { postHref } from "./community";
import { useCookedSeed } from "./cooked-data";
import { COOKED_TITLE, cookedActions, cookedDoneLabel, cookedView, type CookedAction } from "./cooked";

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
  onDone,
  onUnpost,
}: {
  dish: KitchenDish;
  postId: string | null;
  groupName: string | null;
  groupNames: ReadonlyMap<string, string>;
  onPost: () => void;
  /** Unused since SX-2 (Split with a group is gone). */
  onSplit?: () => void;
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
        {/* Split with a group (a money step) went with the ledger (SX-2): a group's dish just says so. */}
        {split.done ? <DoneRow text={groupName ? `Split with ${groupName}` : "Split"} /> : null}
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
