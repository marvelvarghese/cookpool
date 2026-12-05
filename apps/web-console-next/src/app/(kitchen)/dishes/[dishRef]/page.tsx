"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import { useSearchParams } from "next/navigation";
import { CookingPot } from "lucide-react";
import type { KitchenDish } from "@saas/contracts/kitchen";
import { usePathParam } from "@/lib/page-param";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useGroups, useProfile } from "@/components/kitchen/data";
import { KsButton, KsGlassCard, KsPushedScreen, ksButtonClass } from "@/components/ks";
import { useBack } from "@/components/kitchen/back-ui";
import { CanvasDish } from "@/components/kitchen/canvas-dish-ui";
import { RunStatusCard } from "@/components/kitchen/run-ui";
import { canManageGroup, canWriteInGroup, roleFromKitchen } from "@/components/kitchen/groups";
import { memberLabel, sortMembers } from "@/components/kitchen/members";
import { useMembersOf } from "@/components/kitchen/pantry-data";
import { useMemberNames } from "@/components/kitchen/people-data";
import { itemHref } from "@/components/kitchen/pantry";
import { useDish, useDishActions, usePortions } from "@/components/kitchen/dish-data";
import { DishMoney } from "@/components/kitchen/dish-ui";
import { offersSaveAsRecipe } from "@/components/kitchen/recipes";
import { SaveAsRecipeButton } from "@/components/kitchen/recipe-ui";
import { offersShare } from "@/components/kitchen/community-share";
import { DishShareButton, ShareCookSheet, useSharedPost } from "@/components/kitchen/community-share-ui";
import { COOKED_PARAM, cookedActions, dishNextActions, showsCooked } from "@/components/kitchen/cooked";
import { CookedScreen, NextActionList } from "@/components/kitchen/cooked-ui";
import { useDeletePost } from "@/components/kitchen/community-posts-data";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import {
  chargedDish,
  OVER_CLAIMED,
  dishMoneySummary,
  halfOf,
  isSplitOpen,
  moneyFlow,
  parseDishRef,
  sameShares,
  sharesOf,
  splitFor,
  whoHadSome,
  withHalf,
  type ShareDraft,
} from "@/components/kitchen/dish";

/**
 * One dish (CP-17; SM-10 as the canvas's "Simpler — Dish" draws it): its
 * name, who cooked it and what a portion costs, one status word; one count
 * ("2 of 5 left") over a bar; who had some, a row each, any member stepping
 * anyone's portion while it is open (SM-7, with Undo; "by Anu" when someone
 * else set it); the money in at most two lines, the rest behind Details; and
 * one main button — the cook's Finalize. What
 * an owner or admin may do to someone else's stuck dish (set portions,
 * finalize, correct), and the cook's Cancel and Correct it, sit behind one
 * "…" menu at the top. Open dishes are read again every 20 seconds. The
 * address is the plain id, `/dishes/dsh_…`, as the dish-posted email links it.
 */
export default function DishPage() {
  const dishId = parseDishRef(usePathParam("/dishes/:dishRef", "dishRef"));
  if (!dishId) return <DishNotFound />;
  return <DishLoader key={dishId} dishId={dishId} />;
}

function DishLoader({ dishId }: { dishId: string }) {
  const profile = useProfile();
  const dish = useDish(dishId);
  if (dish.loading || profile.loading) return <DishSkeleton />;
  if (dish.error?.code === "not_found") return <DishNotFound />;
  if (dish.error || !dish.data) {
    return (
      <KsPushedScreen title="Dish">
        <KsGlassCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-slate-500 ks-dark:text-slate-400">Couldn&apos;t load this dish. {dish.error?.message ?? ""}</p>
          <KsButton variant="ghost" onClick={dish.reload}>
            Try again
          </KsButton>
        </KsGlassCard>
      </KsPushedScreen>
    );
  }
  // Its money is what SplitEco is sent: what the cook brought plus extras (SX-7).
  return <DishView dish={chargedDish(dish.data)} meId={profile.data?.id ?? null} />;
}

type EditMode = null | "assign" | "correct";

function DishView({ dish, meId }: { dish: KitchenDish; meId: string | null }) {
  const groups = useGroups();
  const group = dish.orgId ? (groups.data?.find((g) => g.id === dish.orgId) ?? null) : null;
  const groupNames = React.useMemo(() => new Map((groups.data ?? []).map((g) => [g.id, g.name] as const)), [groups.data]);
  const members = useMembersOf(dish.orgId);
  const names = useMemberNames(members.data);
  const now = React.useMemo(() => new Date(), []);

  // Your role in the dish's group. While it loads the write actions wait; if
  // the member list can't be read they show, and the server decides.
  const meMember = meId ? members.data?.find((m) => m.subjectId === meId) : undefined;
  const role = meMember ? roleFromKitchen(meMember.role) : null;
  const roleKnown = !dish.orgId || role !== null || members.error !== null || (members.data !== null && !meMember);
  const isCook = meId !== null && meId === dish.cook;
  // Splitting is the cook's; an owner or admin may also split, finalize or
  // correct someone else's dish (a stuck one), from the "…" menu.
  const canSplit = isCook || (dish.orgId !== null && canManageGroup(role));
  const canClaim = dish.orgId !== null && meId !== null && roleKnown && (role === null || canWriteInGroup(role));
  const groupName = dish.orgId ? (group?.name ?? null) : null;
  const people = { meId, names, groupNames };

  // The cook's edit: everyone's portions (a draft dish is always being set),
  // or a correction of a finalized one. Untouched, it follows the dish as it
  // is read again.
  const [mode, setMode] = React.useState<EditMode>(null);
  const [draft, setDraft] = React.useState<ShareDraft[]>(() => sharesOf(dish));
  const [touched, setTouched] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  // The canvas's rows show who had some; "Count someone else in" shows everyone, with −/+.
  const [everyone, setEveryone] = React.useState(false);
  const back = useBack({ groupSlug: group?.slug ?? null });
  const editing: EditMode = mode ?? (dish.state === "draft" && dish.orgId !== null && isCook ? "assign" : null);
  React.useEffect(() => {
    if (!touched) setDraft(sharesOf(dish));
  }, [dish, touched]);

  const startCorrecting = React.useCallback(() => {
    setDraft(sharesOf(dish));
    setTouched(false);
    setNote("");
    setMode("correct");
  }, [dish]);
  const portions = usePortions(dish, meId, names);
  const actions = useDishActions({ dish, meId, names, groupName, onCorrect: startCorrecting });
  const stopEditing = () => {
    setMode(null);
    setTouched(false);
    setDraft(sharesOf(dish));
    actions.setError(null);
  };

  // "Correct it" from a finalize toast elsewhere (Home) lands here with ?correct=1.
  const askedToCorrect = React.useRef(false);
  React.useEffect(() => {
    if (askedToCorrect.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("correct") !== "1") return;
    askedToCorrect.current = true;
    if (dish.state === "finalized" && canSplit) startCorrecting();
    params.delete("correct");
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [dish.state, canSplit, startCorrecting]);

  // Share this cook? (cookpool-community CM-6): the cook's own dish that
  // isn't canceled — from Cooked!'s Post to Community, the
  // page's Post, or `?share=1`. Since CM-9 posting is its own action: a group
  // dish no longer waits for Finalize.
  const canShare = offersShare(true, dish, meId);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [sharedPost, setSharedPost] = useSharedPost(dish.id);
  // Undo on Cooked!'s Posted row (RV-16): the post goes; its toast can put it back.
  const deletePost = useDeletePost();
  const askedToShare = React.useRef(false);
  React.useEffect(() => {
    if (askedToShare.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("share") !== "1") return;
    askedToShare.current = true;
    if (canShare) setShareOpen(true);
    params.delete("share");
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [canShare]);

  // Cooked, then post or split (cookpool-community CM-9): Finish lands on
  // Cooked! here (`?cooked=1`); Split with a group opens from it, from the
  // page's Split, or from Home's reminder (`?split=1`, `?split=org_…` to
  // suggest that group).
  const params = useSearchParams();
  const router = useKitchenRouter();
  const cooked = showsCooked(true, params?.get(COOKED_PARAM) === "1", dish, meId);
  const next = dishNextActions(true, dish, meId, sharedPost);

  // The shares on screen: the cook's edit, or the dish's own (a portion on its
  // way is in it already: SM-5's patch of the cached dish).
  const saved = sharesOf(dish);
  const shares = editing ? draft : saved;
  const dirty = editing !== null && !sameShares(draft, saved);
  const split = splitFor(dish, shares);
  const shared = dish.orgId !== null;
  // Everyone in the group, you first, then by name — viewers too: they eat,
  // and anyone may count them in (SM-6). Each keeps their row as portions change.
  const roster = React.useMemo(
    () => (members.data ? sortMembers(members.data.map((m) => m.subjectId), meId, names) : null),
    [members.data, meId, names],
  );
  const others = shared ? (roster ?? (canClaim && dish.state === "open" && meId ? [meId] : [])) : [];
  const rows = whoHadSome({ dish, shares, split, others, editing: editing !== null, ...people });
  // Anyone (not a viewer) steps anyone's portion while the dish is open.
  const stepping = shared && dish.state === "open" && editing === null && canClaim;
  const flow = moneyFlow({ dish, split, ...people });
  const summary = dishMoneySummary({ dish, split, ...people });

  const startAssigning = () => {
    setDraft(sharesOf(dish));
    setTouched(false);
    setMode("assign");
  };
  const cookName = memberLabel(dish.cook, meId, names);

  const saveEdit = async () => {
    if (editing === "correct") {
      if (await actions.correct(draft, note)) stopEditing();
      return;
    }
    if (await actions.saveShares(draft)) {
      setTouched(false);
      if (dish.state === "open" || !isCook) setMode(null);
    }
  };

  // Everything but the one main button, behind "…" (SM-10): an owner's or
  // admin's way into someone else's stuck dish, and the cook's Cancel and Correct it.
  const menu: { key: string; label: string; onSelect: () => void; destructive?: boolean; disabled?: boolean }[] = [];
  if (!editing && dish.state !== "canceled") {
    if (isCook) {
      if (isSplitOpen(dish)) menu.push({ key: "cancel", label: "Cancel dish", onSelect: () => setConfirmCancel(true), destructive: true });
      else if (shared) menu.push({ key: "correct", label: "Correct it", onSelect: startCorrecting });
    } else if (canSplit && shared) {
      if (dish.state === "draft") menu.push({ key: "assign", label: "Set portions", onSelect: startAssigning });
      if (isSplitOpen(dish)) {
        menu.push({
          key: "finalize",
          label: `Finalize for ${cookName}`,
          onSelect: () => void actions.finalize(),
          disabled: portions.pending || actions.busy !== null,
        });
      } else menu.push({ key: "correct", label: "Correct it", onSelect: startCorrecting });
    }
  }

  const sheets = (
    <>
      {isCook && (shareOpen || canShare) ? (
        <ShareCookSheet dish={dish} groupName={groupName} open={shareOpen} onClose={() => setShareOpen(false)} onPosted={setSharedPost} />
      ) : null}
    </>
  );

  const cancelDialog = (
  <ConfirmDialog
    open={confirmCancel}
    onOpenChange={setConfirmCancel}
    title={`Cancel ${dish.name}?`}
    description="Its ingredients go back to their pantries, and nobody owes for it."
    confirmLabel="Cancel dish"
    cancelLabel="Keep it"
    onConfirm={async () => {
      await actions.cancel();
    }}
  />
  );

  if (cooked) {
    return (
      <>
        <CookedScreen
          dish={dish}
          postId={sharedPost}
          groupName={groupName}
          groupNames={groupNames}
          onPost={() => setShareOpen(true)}
          onSplit={() => {}}
          onDone={() => router.replace("/home")}
          onUnpost={
            sharedPost
              ? () => {
                  const id = sharedPost;
                  setSharedPost(null);
                  deletePost({ id, title: dish.name });
                }
              : undefined
          }
        />
        {sheets}
      </>
    );
  }


  // The Main board's dish page (cookpool-canvas CV-8).
  const editBar =
    editing === "correct" || (editing === "assign" && (dish.state === "open" || !isCook)) ? (
      <div className="flex gap-2.5">
        <button type="button" onClick={stopEditing} disabled={actions.busy !== null} className="cv-press h-[58px] flex-1 rounded-[20px] bg-card text-[17px] font-extrabold disabled:opacity-60">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void saveEdit()}
          disabled={!dirty || split.over || actions.busy !== null}
          aria-busy={actions.busy === "shares" || actions.busy === "correct"}
          className="cv-press h-[58px] flex-[1.4] rounded-[20px] bg-primary text-[17px] font-extrabold text-primary-foreground disabled:opacity-60"
        >
          {editing === "correct" ? "Post correction" : "Save portions"}
        </button>
      </div>
    ) : editing === "assign" && isCook && dirty ? (
      <div className="flex gap-2.5">
        <button type="button" onClick={() => void saveEdit()} disabled={split.over || actions.busy !== null} className="cv-press h-[58px] flex-1 rounded-[20px] bg-card text-[17px] font-extrabold disabled:opacity-60">
          Save for later
        </button>
        <button
          type="button"
          onClick={() => void actions.finalize(draft).then((ok) => ok && setTouched(false))}
          disabled={split.over || portions.pending || actions.busy !== null}
          className="cv-press h-[58px] flex-[1.4] rounded-[20px] bg-primary text-[17px] font-extrabold text-primary-foreground disabled:opacity-60"
        >
          Finalize
        </button>
      </div>
    ) : null;
  const meHalf = canClaim && meId && dish.state === "open" ? portions.halfOf(meId) : null;
  const button = (() => {
    if (!shared || dish.state === "canceled") return null;
    if (isCook && isSplitOpen(dish)) {
      return { onClick: () => void actions.finalize(), disabled: split.over || portions.pending || (actions.busy !== null && actions.busy !== "finalize"), done: false, busy: actions.busy === "finalize" };
    }
    if (!isCook && canClaim && dish.state === "open") return { onClick: back, disabled: portions.pending, done: false, busy: false };
    return null;
  })();
  return (
    <>
      <CanvasDish
        dish={dish}
        isCook={isCook}
        cookName={cookName}
        groupName={groupName}
        split={split}
        rows={rows}
        myHalf={meHalf}
        myMax={meId ? portions.limitOf(meId) : 0}
        onMyStep={(delta) => meId && portions.step(meId, delta)}
        stepFor={(row) => {
          if (row.exactMinor !== null) return null;
          if (editing) {
            return {
              value: row.half,
              max: dish.portionsHalf,
              onStep: (delta) => {
                setTouched(true);
                actions.setError(null);
                setDraft((cur) => withHalf(cur, row.subjectId, Math.max(0, Math.min(dish.portionsHalf, halfOf(cur, row.subjectId) + delta))));
              },
            };
          }
          if (stepping && everyone) return { value: portions.halfOf(row.subjectId), max: portions.limitOf(row.subjectId), onStep: (delta) => portions.step(row.subjectId, delta) };
          return null;
        }}
        menu={menu}
        onBack={back}
        button={editBar ? null : button}
        editing={editBar}
        everyone={everyone}
        alert={actions.error ?? (split.over ? OVER_CLAIMED : null)}
        below={
          <>
            {stepping && !everyone ? (
              <button type="button" onClick={() => setEveryone(true)} className="min-h-11 w-full text-[13px] font-bold text-muted-foreground">
                Count someone else in
              </button>
            ) : null}
            {editing === "correct" ? (
              <label className="block rounded-[24px] bg-card p-3.5">
                <span className="text-[13px] font-extrabold text-muted-foreground">WHY? (OPTIONAL)</span>
                <input value={note} maxLength={500} placeholder="Dev had seconds" onChange={(e) => setNote(e.target.value)} className="mt-1 h-11 w-full border-0 bg-transparent text-base font-bold outline-none" />
              </label>
            ) : null}
            {!editing && isCook && dish.state === "finalized" && dish.leftoverItemId ? (
              <Link href={itemHref({ kind: "personal", itemId: dish.leftoverItemId })} className="cv-press flex min-h-11 items-center justify-center text-[13px] font-bold text-primary">
                Open the leftovers
              </Link>
            ) : null}
            {!editing && dish.orgId ? <RunStatusCard orgId={dish.orgId} runId={dish.id} /> : null}
            {!editing ? <DishMoney dish={dish} summary={summary} flow={flow} people={people} now={now} /> : null}
            {!editing && offersSaveAsRecipe(true, dish) ? <SaveAsRecipeButton dishId={dish.id} /> : null}
            {!editing && (next.post === "offer" || next.split) ? (
              <NextActionList
                actions={cookedActions({ postId: null, orgId: null, groupName: null }).filter((a) => (a.id === "post" ? next.post === "offer" : next.split))}
                postId={sharedPost}
                dishId={dish.id}
                onPost={() => setShareOpen(true)}
                onSplit={() => {}}
              />
            ) : null}
            {!editing && next.post === "posted" ? <DishShareButton postId={sharedPost} onShare={() => setShareOpen(true)} /> : null}
          </>
        }
      />
      {sheets}
      {cancelDialog}
    </>
  );
}

function DishNotFound() {
  return (
    <KsPushedScreen title="Dish">
      <KsGlassCard className="flex gap-4 p-5">
        <CookingPot className="mt-0.5 h-6 w-6 shrink-0 text-slate-400" aria-hidden />
        <div className="min-w-0 space-y-3">
          <h2 className="font-ks-display text-lg font-bold">This dish isn&apos;t here</h2>
          <Link href="/groups" className={ksButtonClass("ghost")}>
            Your groups
          </Link>
        </div>
      </KsGlassCard>
    </KsPushedScreen>
  );
}

function DishSkeleton() {
  return (
    <KsPushedScreen>
    <div className="space-y-4" aria-hidden>
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
    </KsPushedScreen>
  );
}
