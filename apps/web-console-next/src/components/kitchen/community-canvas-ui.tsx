"use client";

import * as React from "react";
import Link from "./link";
import type { FeedTab } from "@saas/contracts/kitchen";
import { CanvasFace } from "../canvas/kit";
import { KsPushedScreen, KsSegmented } from "@/components/ks";
import { FoodIcon } from "./food-icon-ui";
import { FOOD_ICONS, FOOD_TINT_VAR, foodIconFor } from "./food-icons";
import { useKitchenRouter } from "./transition-ui";
import { ACTIVITY_HREF, COMMUNITY_HREF, PEOPLE_SEARCH_HREF } from "./community";
import { FEED_HEADINGS, FEED_TAB_LABELS, feedHref, type PostCard } from "./community-posts";
import { unreadBadge } from "./community-activity";

/**
 * Community as the canvas draws it (cookpool-canvas CV-14, Community.dc.html):
 * the header (Back, "Community" 24/800, Find people), Feed | Activity, and
 * the post card — the face, name and @handle, the dish as a food icon on its
 * tint, the dish and its line, then ♡ and Save recipe. Parts only: no reads
 * or writes, so each renders in tests.
 */

export type CommunityPane = "feed" | "activity";

/** KS-16: the round Find people button in the Community header (people search). */
export function FindPeopleLink() {
  return (
    <Link
      href={PEOPLE_SEARCH_HREF}
      aria-label="Find people"
      className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-700 shadow-sm ks-dark:border-white/10 ks-dark:bg-[#121821] ks-dark:text-slate-200"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
    </Link>
  );
}

/**
 * KS-16: Community, Back and Find people in the fixed header, Feed | Activity under it; only the
 * list below scrolls.
 */
export function CommunityShell({ pane, unread = null, children }: { pane: CommunityPane; unread?: number | null; children: React.ReactNode }) {
  return (
    <KsPushedScreen title="Community" action={<FindPeopleLink />} header={<CommunityPanes pane={pane} unread={unread} />}>
      {children}
    </KsPushedScreen>
  );
}

/** The label of Activity in the switch: the unread count beside it when there is one (the bell's count). */
export function activityLabel(unread: number | null | undefined): string {
  const badge = unreadBadge(unread);
  return badge ? `Activity · ${badge}` : "Activity";
}

/** Feed | Activity: the address is the choice (`/community`, `/community/activity`). */
export function CommunityPanes({ pane, unread = null }: { pane: CommunityPane; unread?: number | null }) {
  const router = useKitchenRouter();
  return (
    <KsSegmented<CommunityPane>
      label="Community"
      value={pane}
      options={[
        { id: "feed", label: "Feed" },
        { id: "activity", label: activityLabel(unread) },
      ]}
      onChange={(v) => v !== pane && router.push(v === "feed" ? COMMUNITY_HREF : ACTIVITY_HREF)}
    />
  );
}

/** Whose posts the feed shows (the board draws one feed): a quiet line, and the other choice beside it. */
export function FeedChoice({ tab }: { tab: FeedTab }) {
  const other: FeedTab = tab === "following" ? "discover" : "following";
  return (
    <nav aria-label="Feed" className="flex min-h-11 items-center justify-between gap-3">
      <h2 className="text-[13px] font-bold text-muted-foreground">{FEED_HEADINGS[tab]}</h2>
      <Link href={feedHref(other)} replace scroll={false} className="cv-press flex min-h-11 items-center text-[13px] font-extrabold text-primary">
        Show {FEED_TAB_LABELS[other].toLowerCase()}
      </Link>
    </nav>
  );
}

/** The card's second line: the numbers, then when ("6 bowls · 2h · yesterday"). */
export function postSubline(card: Pick<PostCard, "tiles" | "author" | "recipeLine">): string {
  const parts = card.tiles.map((t) => t.value);
  // The meta's @handle is on the author row already.
  for (const m of card.author.meta.split(" · ")) if (m && !m.startsWith("@")) parts.push(m);
  return parts.length > 0 ? parts.join(" · ") : card.recipeLine ?? "";
}

/** The board's two buttons under a post: 42 tall, radius 14, 14/800. */
export const POST_LIKE = "cv-press flex h-[42px] items-center justify-center gap-1 rounded-[14px] bg-background text-[14px] font-extrabold tabular-nums";
export const POST_SAVE = "cv-press flex h-[42px] items-center justify-center rounded-[14px] bg-[hsl(var(--cp-accent-tint))] text-[14px] font-extrabold text-[hsl(var(--cp-accent-text))] disabled:opacity-70";

/**
 * One post (the board's card): the author row (their profile; `more` is the
 * ⋯ for report, mute and block), the dish as a food icon on its tint opening
 * the post, the dish and its line, then ♡ with the count and `save` (Save
 * recipe; without a recipe, the comments).
 */
export function CanvasPostCard({ card, onLike, save, more }: { card: PostCard; onLike: () => void; save: React.ReactNode; more?: React.ReactNode }) {
  const sub = postSubline(card);
  const who = (
    <>
      <CanvasFace name={card.author.name} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-extrabold">{card.author.name}</span>
        {card.author.handle ? <span className="block truncate text-[12px] font-semibold text-muted-foreground">@{card.author.handle}</span> : null}
      </span>
    </>
  );
  return (
    <article data-cv="post" aria-labelledby={`post-${card.id}`} className="flex flex-col gap-3 rounded-[24px] bg-card p-3.5">
      <div className="flex items-center gap-2.5">
        {card.author.href ? (
          <Link href={card.author.href} className="flex min-w-0 flex-1 items-center gap-2.5">
            {who}
          </Link>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2.5">{who}</span>
        )}
        {more}
      </div>
      <Link href={card.href} className="cv-press flex flex-col gap-3">
        <PostFoodHero title={card.title} />
        <span>
          <span id={`post-${card.id}`} className="block break-words text-[17px] font-extrabold">{card.title}</span>
          {sub ? <span className="block text-[13px] font-semibold text-muted-foreground">{sub}</span> : null}
        </span>
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={card.yum.on} aria-label={`${card.yum.on ? "Liked" : "Like"} ${card.title}, ${card.yum.count}`} onClick={onLike} className={POST_LIKE}>
          <span aria-hidden="true" className={card.yum.on ? "text-primary" : undefined}>{card.yum.on ? "♥" : "♡"}</span> {card.yum.count}
        </button>
        {save}
      </div>
    </article>
  );
}

/** The dish as the board draws it: its food icon (84) on its tint, 150 tall, radius 18; taller on the post's page. */
export function PostFoodHero({ title, tall = false }: { title: string; tall?: boolean }) {
  const icon = foodIconFor(title);
  return (
    <span aria-hidden="true" data-food-hero={icon} style={{ background: FOOD_TINT_VAR[FOOD_ICONS[icon].tint] }} className={tall ? "flex h-[200px] items-center justify-center rounded-[18px]" : "flex h-[150px] items-center justify-center rounded-[18px]"}>
      <FoodIcon name={icon} size={tall ? 104 : 84} />
    </span>
  );
}

/** The round ⋯ on a post's author row. */
export function PostMoreButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={`More: report, mute or block · ${label}`} aria-haspopup="dialog" onClick={onClick} className="cv-press grid h-[34px] w-[34px] shrink-0 place-items-center rounded-xl bg-background text-[15px] font-extrabold text-muted-foreground">
      ⋯
    </button>
  );
}

/** A feed loading: two grey cards the board's size. */
export function CanvasPostSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3.5">
      <span className="h-[290px] animate-pulse rounded-[24px] bg-card" />
      <span className="h-[290px] animate-pulse rounded-[24px] bg-card" />
    </div>
  );
}
