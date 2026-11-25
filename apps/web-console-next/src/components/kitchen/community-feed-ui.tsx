"use client";

import * as React from "react";
import Link from "./link";
import { useSearchParams } from "next/navigation";
import type { CommunityPost, FeedTab, PostRecipe } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { KCard, K_BUTTON_QUIET } from "./kit";
import { useKitchenRouter } from "./transition-ui";
import { savedCopyOf } from "./cook-hub";
import { recipeHref } from "./recipes";
import { useCopyRecipe, useMyRecipes } from "./recipes-data";
import { EmptyLine, GREEN_BUTTON } from "./community-views";
import { NO_COOKS_TEXT, postHref } from "./community";
import { SAVE_RECIPE, commentsHeading, cookThis, feedEmpty, feedTabFrom, postCard } from "./community-posts";
import { CanvasPostCard, CanvasPostSkeleton, FeedChoice, POST_SAVE, PostMoreButton } from "./community-canvas-ui";
import { useFeed, useProfilePosts, useYum, type PagedRead } from "./community-posts-data";
import { PostMenuSheet, ReportSheet, type ReportTarget } from "./community-report-ui";

/**
 * The feed in the app (cookpool-community CM-6, the canvas's
 * `CommunityFeed`): Following · Discover (`?tab=`), post cards, the next
 * page read as you near the end, and each tab's empty state; the same cards
 * fill a profile's Cooks. A card's Yum is instant; Cook this saves your copy
 * of the recipe (RC's copy, with Undo) and opens it, and reads "Saved ✓"
 * after.
 */

/** Your recipes' ids, and your copies by source, for Cook this. */
function useMine() {
  const mine = useMyRecipes();
  return React.useMemo(() => ({ data: mine.data, ownIds: new Set((mine.data ?? []).filter((r) => r.mine && !r.source).map((r) => r.id)) }), [mine.data]);
}

/**
 * Save recipe (the board's second button): your own recipe reads Cook this
 * and opens it; your copy reads Saved ✓ and opens it; else it saves your copy
 * (RC's copy, with Undo) and opens it.
 */
export function SaveRecipeButton({ recipe, mine }: { recipe: PostRecipe; mine: ReturnType<typeof useMine> }) {
  const router = useKitchenRouter();
  const copy = useCopyRecipe();
  const [state, setState] = React.useState<{ kind: "idle" } | { kind: "saving" } | { kind: "saved"; id: string }>({ kind: "idle" });
  const copyId = state.kind === "saved" ? state.id : savedCopyOf(recipe.id, mine.data);
  const what = cookThis(recipe, { ownIds: mine.ownIds, copyId: state.kind === "saving" ? null : copyId, saving: state.kind === "saving" });
  if (what.kind === "none") return null;
  if (what.kind === "open" || what.kind === "saved") {
    return (
      <Link href={recipeHref(what.recipeId)} className={POST_SAVE}>
        {what.label}
        <span className="sr-only"> · {recipe.name}</span>
      </Link>
    );
  }
  return (
    <button
      type="button"
      disabled={what.kind === "saving"}
      onClick={() => {
        setState({ kind: "saving" });
        void copy({ recipe, code: recipe.linkCode, onUndone: () => setState({ kind: "idle" }) }).then((r) => {
          if (!r.ok) {
            setState({ kind: "idle" });
            return;
          }
          setState({ kind: "saved", id: r.data.recipe.id });
          router.push(recipeHref(r.data.recipe.id));
        });
      }}
      className={POST_SAVE}
    >
      {what.kind === "saving" ? what.label : SAVE_RECIPE}
      <span className="sr-only"> · {recipe.name} to your recipes</span>
    </button>
  );
}

/** The post page's Cook this, as Save recipe: the same button. */
export const CookThisButton = SaveRecipeButton;

/** Cards over a paged read: each with Yum, ⋯ (report, mute, block; yours: who sees it, delete) and Cook this; the next page near the end. */
export function PostList({ read, empty }: { read: PagedRead<CommunityPost>; empty: React.ReactNode }) {
    const mine = useMine();
  const yum = useYum();
  const [now] = React.useState(() => new Date());
  const [menu, setMenu] = React.useState<CommunityPost | null>(null);
  const [report, setReport] = React.useState<ReportTarget | null>(null);
  const end = React.useRef<HTMLDivElement>(null);
  const { hasMore, loadMore } = read;

  // Near the end (600 px before it), the next page.
  React.useEffect(() => {
    const el = end.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore]);

  if (read.loading) return <CanvasPostSkeleton />;
  if (read.failed) {
    return (
      <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted-foreground">Couldn&apos;t load the posts.</p>
        <Button variant="outline" className={K_BUTTON_QUIET} onClick={read.reload}>
          Try again
        </Button>
      </KCard>
    );
  }
  if (read.items.length === 0) return <>{empty}</>;
  return (
    <>
      <div className="flex flex-col gap-3.5">
        {read.items.map((post) => (
          <CanvasPostCard
            key={post.id}
            card={postCard(post, now, mine.ownIds)}
            onLike={() => yum(post)}
            more={post.mine ? null : <PostMoreButton label={post.title} onClick={() => setMenu(post)} />}
            save={
              post.recipe ? (
                <SaveRecipeButton recipe={post.recipe} mine={mine} />
              ) : (
                <Link href={postHref(post.id)} className={POST_SAVE}>
                  {commentsHeading(post.comments.count)}
                </Link>
              )
            }
          />
        ))}
      </div>
      <div ref={end} aria-hidden className="h-px" />
      {hasMore ? (
        <button type="button" onClick={loadMore} disabled={read.loadingMore} className="min-h-11 self-center rounded-xl px-4 text-[15px] font-medium text-cp-accent-text hover:bg-accent disabled:opacity-60">
          {read.loadingMore ? "Loading…" : "More"}
        </button>
      ) : null}
      <PostMenuSheet post={menu} onClose={() => setMenu(null)} onReport={setReport} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </>
  );
}

/** The feed under Feed | Activity: whose posts (Following or Everyone, `?tab=`), then the cards. */
export function CommunityFeed() {
  const params = useSearchParams();
  const tab = feedTabFrom(params?.get("tab"));
  return (
    <section aria-label="Feed" className="flex flex-col gap-3.5">
      <FeedChoice tab={tab} />
      <FeedTabBody key={tab} tab={tab} />
    </section>
  );
}

function FeedTabBody({ tab }: { tab: FeedTab }) {
  const read = useFeed(tab);
  const e = feedEmpty(tab);
  return (
    <PostList
      read={read}
      empty={
        <div className="flex flex-col items-center gap-1.5 rounded-[24px] bg-card px-6 py-10 text-center">
          <p className="text-base font-medium">{e.title}</p>
          <p className="text-sm font-normal text-muted-foreground">{e.sub}</p>
          {e.action ? (
            <Link href={e.action.href} className={cn("mt-2 flex min-h-11 items-center rounded-xl px-5 text-[15px] font-medium", GREEN_BUTTON)}>
              {e.action.label}
            </Link>
          ) : null}
        </div>
      }
    />
  );
}

/** A profile's Cooks: their posts you may see, as cards. */
export function ProfileCooks({ handle }: { handle: string }) {
  const read = useProfilePosts(handle, true);
  return (
    <div className="flex flex-col gap-3">
      <PostList read={read} empty={<EmptyLine>{NO_COOKS_TEXT}</EmptyLine>} />
    </div>
  );
}
