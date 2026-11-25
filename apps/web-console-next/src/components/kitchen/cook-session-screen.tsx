"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { cookSessions, useCookSession } from "@/lib/cook-session-store";
import { newFrame } from "@/lib/features";
import { afterFinishHref } from "./community-share";
import { rememberStepSeed } from "./community-share-ui";
import { readLongPrep } from "@/lib/long-prep-store";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CLOSE_44, KCard, K_BUTTON, K_BUTTON_QUIET } from "./kit";
import { useProfile } from "./data";
import { useRecipe, useRecipeMatch } from "./cook-session-data";
import { SESSION_SHEET } from "./cook-finish-sheet";
import { rememberCookedSeed } from "./cooked-data";
import { cookedSeedOf } from "./cooked";
import { guidedScreen, guidedSessionFromRecipe, withLongPrepMemory } from "./cook-guided";
import { useCancelServerTimers, useGuideTimers } from "./cook-guided-data";
import { GuidedCook } from "./cook-guided-screen";
import { DiscardPromptBody, useNow } from "./cook-session-ui";
import { CanvasCook } from "./canvas-cook-ui";
import { SESSION_PARENT, SESSION_PATH, blankSession, discardPrompt, factorParam, openChoice, recipeParam, type CookSession } from "./cook-session";
import { useKitchenRouter } from "./transition-ui";

/**
 * The cooking session's screen (cookpool-recipes RC-6, design §4.2, the
 * canvas's `LiveCook`) at `/cook/session`: blank, or from a recipe at a
 * factor (`?recipe=rcp_…&f=450`, RC-5's Start cooking). The draft lives on
 * the device (`lib/cook-session-store.ts`), one at a time: opening another
 * recipe while one is open asks "Finish or discard Chicken curry?" first.
 *
 * Every change is the pure draft's (`cook-session.ts`), written back at once,
 * so the session follows you across tabs and survives a reload. The items it
 * takes from are read fresh as you cook (the usable-items list, else each on
 * its own), for what they cost and what is left. Since cookpool-canvas CV-7
 * the session is the Main board's dish page (`CanvasCook`): Kitchen's tray
 * carries its picks here, and Cook & post posts through the existing writes
 * (`useFinishSession`).
 */
export function CookSessionScreen() {
  const profile = useProfile();
  const params = useSearchParams();
  const recipeId = recipeParam(params?.get("recipe"));
  const f = factorParam(params?.get("f"));
  const meId = profile.data?.id ?? null;
  if (meId) return <SessionGate meId={meId} wanted={recipeId ? { recipeId, f } : null} />;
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
  return <SessionSkeleton />;
}

/** One session at a time: resume the one here, start one, or ask first. */
function SessionGate({ meId, wanted }: { meId: string; wanted: { recipeId: string; f: number } | null }) {
  const router = useKitchenRouter();
  const session = useCookSession(meId);
  const cancelTimers = useCancelServerTimers();
  // Finishing or discarding clears the draft on the way out: nothing new starts behind it.
  const [leaving, setLeaving] = React.useState(false);
  const choice = openChoice(session, wanted ? { recipeId: wanted.recipeId } : null);
  const blankStart = choice === "start" && wanted === null && !leaving;
  React.useEffect(() => {
    if (blankStart) cookSessions.write(meId, blankSession(new Date()));
  }, [blankStart, meId]);

  if (leaving) return <SessionSkeleton />;
  if (choice === "ask" && session) {
    return (
      <AskOneAtATime
        session={session}
        onResume={() => router.replace(SESSION_PATH)}
        onDiscard={() => {
          cancelTimers(session);
          cookSessions.clear(meId);
        }}
      />
    );
  }
  if (choice === "start" && wanted) return <StartFromRecipe meId={meId} recipeId={wanted.recipeId} f={wanted.f} />;
  if (!session || choice === "start") return <SessionSkeleton />;
  // A recipe with steps cooks step by step (cookpool-guided GC-5), until Just tick what I use.
  if (guidedScreen(session, newFrame())) return <GuidedCook meId={meId} session={session} onLeave={() => setLeaving(true)} />;
  return <LiveCook meId={meId} session={session} onLeave={() => setLeaving(true)} />;
}

/** From a recipe: read it and the match at `f`, then the draft is made from them, and the address drops its query. */
function StartFromRecipe({ meId, recipeId, f }: { meId: string; recipeId: string; f: number }) {
  const router = useKitchenRouter();
  const recipe = useRecipe(recipeId, f);
  const match = useRecipeMatch(recipeId, f);
  const made = React.useRef(false);
  React.useEffect(() => {
    if (made.current || !recipe.data || !match.data) return;
    made.current = true;
    const now = new Date();
    // Long prep done or started on the recipe page (GC-6) is so here too.
    cookSessions.write(meId, withLongPrepMemory(guidedSessionFromRecipe(recipe.data.recipe, recipe.data.lastCook, match.data, now), readLongPrep(), now));
    router.replace(SESSION_PATH);
  }, [meId, recipe.data, match.data, router]);
  const error = recipe.error ?? match.error;
  if (error) {
    return (
      <KCard className="space-y-3 p-5">
        <p className="text-[15px] font-medium">Couldn&apos;t start cooking that recipe.</p>
        <p className="text-sm text-muted-foreground">
          {error.code === "not_found" ? "It isn't one you can see any more." : error.message}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            className={K_BUTTON_QUIET}
            onClick={() => {
              recipe.reload();
              match.reload();
            }}
          >
            Try again
          </Button>
          <Button variant="ghost" className={K_BUTTON} onClick={() => router.replace(SESSION_PARENT)}>
            Back to Cook
          </Button>
        </div>
      </KCard>
    );
  }
  return <SessionSkeleton />;
}

/** "Finish or discard Chicken curry?": Resume goes to it; Discard and start drops it for the recipe asked for. */
function AskOneAtATime({ session, onResume, onDiscard }: { session: CookSession; onResume: () => void; onDiscard: () => void }) {
  const prompt = discardPrompt(session);
  return (
    <>
      <SessionSkeleton />
      <Sheet open onOpenChange={(open) => (open ? undefined : onResume())}>
        <SheetContent side="bottom" aria-describedby={undefined} className={cn(SHEET, CLOSE_44)}>
          <div aria-hidden className="mx-auto mb-1 h-1.5 w-10 shrink-0 rounded-full bg-border" />
          <SheetTitle className="pr-12 text-[22px] font-medium leading-tight">{prompt.title}</SheetTitle>
          <DiscardPromptBody prompt={prompt} onResume={onResume} onDiscard={onDiscard} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function SessionSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-72 w-full rounded-[22px]" />
      <Skeleton className="h-14 w-full rounded-2xl" />
    </div>
  );
}

const SHEET = SESSION_SHEET;

/** The session itself: the dish page (cookpool-canvas CV-7). Posting lands on Cooked!. */
function LiveCook({ meId, session, onLeave }: { meId: string; session: CookSession; onLeave: () => void }) {
  const router = useKitchenRouter();
  // Server timers guided mode left to cancel (GC-5: Just tick what I use stops them), and any on leaving.
  const now = useNow(1000);
  useGuideTimers(meId, session, now, true);
  const cancelTimers = useCancelServerTimers();
  return (
    <CanvasCook
      meId={meId}
      session={session}
      onLeave={() => {
        onLeave();
        cancelTimers(session);
      }}
      onFinished={(out) => {
        onLeave();
        cancelTimers(session);
        cookSessions.clear(meId);
        // Cooked!, with Post to Community and Split with a group (cookpool-community CM-9).
        rememberStepSeed(out.dish.id, session.guide);
        rememberCookedSeed(out.dish.id, cookedSeedOf(session, new Date()));
        router.push(afterFinishHref(out.dish, newFrame()));
      }}
    />
  );
}
