import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ActivityItem, CommunityPost, KitchenDish, MyProfile, PostComment } from "@saas/contracts/kitchen";
import { applyPatches, type CacheLike } from "@web-console-next/lib/optimistic";
import { qk } from "@web-console-next/lib/query-keys";
import { pushRows } from "@web-console-next/lib/push";
import { PULL_PAGES, pullsToRefresh } from "@web-console-next/components/kitchen/gestures";
import {
  AUDIENCE_WORDS,
  authorHiddenPatches,
  commentAddedPatches,
  commentBody,
  commentRefusalText,
  commentRemovedPatches,
  commentRights,
  commentSavedPatches,
  commentsOf,
  cookThis,
  feedEmpty,
  feedHref,
  feedTabFrom,
  postAddedPatches,
  FEED_HEADINGS,
  FEED_TAB_LABELS,
  postCard,
  postNumbers,
  postMenuItems,
  postRemovedPatches,
  shortAgo,
  statTiles,
  stepCompareText,
  yumLabel,
  yumNamesText,
  yumPatches,
  yumToggled,
} from "@web-console-next/components/kitchen/community-posts";
import {
  afterFinishHref,
  audienceOptions,
  composerRecipeLine,
  createPostRequest,
  dishPostable,
  offersShare,
  parseSharedPosts,
  parseStepSeed,
  postButtonLabel,
  postRefusal,
  postedToast,
  previewOf,
  shareDefaults,
  shareTopLine,
  showRows,
  stepSeedOf,
  withSharedPost,
} from "@web-console-next/components/kitchen/community-share";
import {
  REPORT_REASON_ROWS,
  activityGroups,
  activityLine,
  activityWho,
  bellLabel,
  markReadBefore,
  moreRequestsText,
  reportRequest,
  reportTitle,
  unreadBadge,
} from "@web-console-next/components/kitchen/community-activity";
import { StatTiles } from "@web-console-next/components/kitchen/community-post-views";
import { CanvasPostCard, activityLabel } from "@web-console-next/components/kitchen/community-canvas-ui";
import type { CookGuide } from "@web-console-next/components/kitchen/cook-guide-draft";

// cookpool-community CM-6 (design §4, the canvas row "Community": CommunityFeed,
// ShareCook, PostDetail, CommunityActivity): the feed, the post card, a post's
// page, Share this cook?, reports and Activity, as pure rules.

const NOW = new Date("2026-11-08T12:00:00");
const ANU = { userId: "usr_anu", handle: "anucooks", name: "Anu Mathew", about: null, privacy: "public" as const };
const DEV = { userId: "usr_dev", handle: "devmakesdal", name: "Dev Rao", about: null, privacy: "public" as const };

function post(over: Partial<CommunityPost> = {}): CommunityPost {
  return {
    id: "pst_1",
    author: ANU,
    title: "Chicken curry",
    caption: "Halved it for the three of us.",
    audience: "followers",
    show: { size: true, time: true, ate: true, steps: true },
    stats: { size: { factorMilli: 500, main: { name: "chicken", qtyMilli: 450_000, unit: "g" }, portionsHalf: 6 }, minutes: 48, ate: 3, steps: { done: 9, total: 9 } },
    recipe: { id: "rcp_curry", name: "Chicken curry", linkCode: "abc123" },
    yums: { count: 12, mine: false, names: ["Dev Rao", "Meera Iyer"] },
    comments: { count: 3 },
    mine: false,
    createdAt: new Date(NOW.getTime() - 2 * 3600_000).toISOString(),
    editedAt: null,
    ...over,
  };
}

function dish(over: Partial<KitchenDish> = {}): KitchenDish {
  return {
    id: "dsh_1",
    cook: "usr_me",
    orgId: null,
    name: "Chicken curry",
    portionsHalf: 6,
    portions: 3,
    state: "finalized",
    shares: [],
    recipeId: "rcp_curry",
    recipeFactorMilli: 500,
    ...over,
  } as KitchenDish;
}

function myProfile(over: Partial<MyProfile> = {}): MyProfile {
  return { ...ANU, userId: "usr_me", handle: "me_cooks", name: "Rahul", handleChangedAt: null, nextHandleChangeAt: null, createdAt: "", updatedAt: "", ...over };
}

function cache(entries: Record<string, unknown>): CacheLike & { data: Map<string, unknown> } {
  const data = new Map(Object.entries(entries));
  return {
    data,
    entries: (prefix) => [...data].filter(([k]) => JSON.parse(k).slice(0, prefix.length).every((v: unknown, i: number) => v === prefix[i])).map(([k, v]) => [JSON.parse(k), v] as const),
    get: (key) => data.get(JSON.stringify(key)),
    set: (key, value) => void data.set(JSON.stringify(key), value),
  };
}
const k = (key: readonly unknown[]) => JSON.stringify(key);

// ── The feed and the card ─────────────────────────────────────────

describe("the feed", () => {
  it("is Following unless ?tab=discover, and each tab has its empty state", () => {
    expect(feedTabFrom(null)).toBe("following");
    expect(feedTabFrom("discover")).toBe("discover");
    expect(feedTabFrom("nope")).toBe("following");
    expect(feedHref("following")).toBe("/community");
    expect(feedHref("discover")).toBe("/community?tab=discover");
    expect(feedEmpty("following")).toEqual({ title: "Follow cooks to see their cooks here", sub: "Your own posts show here too.", action: { label: "Find cooks", href: "/community/search" } });
    expect(feedEmpty("discover").action).toBeNull();
  });

  it("pulls to refresh on the feed and Activity, not on a post (its comment box) or a profile", () => {
    expect(PULL_PAGES).toEqual(expect.arrayContaining(["/community", "/community/activity"]));
    expect(pullsToRefresh("/community")).toBe(true);
    expect(pullsToRefresh("/p/pst_1")).toBe(false);
    expect(pullsToRefresh("/u/anucooks")).toBe(false);
  });
});

describe("the post card", () => {
  it("says who, when and for whom, and the audiences in words", () => {
    const c = postCard(post(), NOW, new Set());
    expect(c.author).toMatchObject({ name: "Anu Mathew", meta: "@anucooks · 2 h · Followers", href: "/u/anucooks", initials: "AM" });
    expect(AUDIENCE_WORDS).toEqual({ followers: "Followers", public: "Public", me: "Just me" });
    expect(postCard(post({ audience: "public" }), NOW, new Set()).author.meta).toBe("@anucooks · 2 h · Public");
    expect(postCard(post({ author: null, mine: true, audience: "me" }), NOW, new Set()).author).toMatchObject({ name: "You", meta: "2 h · Just me", href: null });
    expect(shortAgo(new Date(NOW.getTime() - 30_000).toISOString(), NOW)).toBe("now");
    expect(shortAgo(new Date(NOW.getTime() - 5 * 60_000).toISOString(), NOW)).toBe("5 min");
    expect(shortAgo("2026-11-07T09:00:00", NOW)).toBe("yesterday");
  });

  it("shows the chosen stats as up to four tiles, and only those the post carries", () => {
    expect(statTiles(post().stats)).toEqual([
      { id: "size", value: "450 g", label: "size" },
      { id: "time", value: "48 min", label: "time" },
      { id: "ate", value: "3", label: "ate" },
      { id: "steps", value: "9/9", label: "steps" },
    ]);
    expect(statTiles({ size: { factorMilli: null, main: null, portionsHalf: 8 }, ate: 4 })).toEqual([
      { id: "size", value: "4", label: "portions" },
      { id: "ate", value: "4", label: "ate" },
    ]);
    expect(statTiles({})).toEqual([]);
    const out = renderToStaticMarkup(React.createElement(StatTiles, { tiles: statTiles({ minutes: 75 }) }));
    expect(out).toContain("1 h 15 min");
  });

  it("carries the recipe line, the RC tile colours and the caption", () => {
    const c = postCard(post(), NOW, new Set());
    expect(c.recipeLine).toBe("With the recipe · cooked at 450 g");
    expect(postCard(post(), NOW, new Set(["rcp_curry"])).recipeLine).toBe("Your recipe · cooked at 450 g");
    expect(postCard(post({ recipe: null, stats: {} }), NOW, new Set()).recipeLine).toBeNull();
    expect(c.tile.initial).toBe("C");
    expect(c.tile.bg).toMatch(/^hsl\(var\(--cp-/);
    expect(postCard(post({ caption: "  " }), NOW, new Set()).caption).toBeNull();
    expect(c.yum).toEqual({ on: false, label: "Yum · 12", count: 12 });
  });

  it("Cook this: none without a recipe, opens your own, reads Saved ✓ for your copy, else copies", () => {
    const r = post().recipe;
    expect(cookThis(null, { ownIds: new Set(), copyId: null, saving: false })).toEqual({ kind: "none" });
    expect(cookThis(r, { ownIds: new Set(["rcp_curry"]), copyId: null, saving: false })).toEqual({ kind: "open", recipeId: "rcp_curry", label: "Cook this" });
    expect(cookThis(r, { ownIds: new Set(), copyId: "rcp_copy", saving: false })).toEqual({ kind: "saved", recipeId: "rcp_copy", label: "Saved ✓" });
    expect(cookThis(r, { ownIds: new Set(), copyId: null, saving: true })).toEqual({ kind: "saving", label: "Saved ✓" });
    expect(cookThis(r, { ownIds: new Set(), copyId: null, saving: false })).toEqual({ kind: "copy", label: "Cook this" });
  });

  it("draws the board's card (CV-14): the author, the dish as a food icon opening the post, ♡ and the save", () => {
    const out = renderToStaticMarkup(
      React.createElement(CanvasPostCard, { card: postCard(post({ yums: { count: 1, mine: true, names: [] } }), NOW, new Set()), onLike: () => undefined, save: React.createElement("span", null, "SAVE") }),
    );
    expect(out).toContain('href="/u/anucooks"');
    expect(out).toContain(">@anucooks<");
    expect(out).toMatch(/<a [^>]*href="\/p\/pst_1"[^>]*>.*data-food-hero=.*Chicken curry.*<\/a>/);
    expect(out).toContain("h-[150px]");
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain("SAVE");
  });

  it("puts the unread count on the bell", () => {
    expect(unreadBadge(0)).toBeNull();
    expect(unreadBadge(null)).toBeNull();
    expect(unreadBadge(3)).toBe("3");
    expect(unreadBadge(12)).toBe("9+");
    expect(bellLabel(3)).toBe("Activity, 3 new");
    expect(bellLabel(0)).toBe("Activity");
    // CV-14: the count sits on Feed | Activity's Activity.
    expect(activityLabel(3)).toBe("Activity · 3");
    expect(activityLabel(0)).toBe("Activity");
  });
});

// ── Notifications, and today's frame ──────────────────────────────

describe("with newFrame false nothing changes", () => {
  it("lists today's three push kinds, and Community's five only in the new frame", () => {
    expect(pushRows(false).map((r) => r.kind)).toEqual(["kitchen.portion_set", "kitchen.dish_posted", "kitchen.paid_you"]);
    expect(pushRows(true).slice(3, 8).map((r) => r.title)).toEqual(["New followers", "Follow requests", "Comments", "Yums", "Cooked your recipe"]);
  });

  it("finishes to the dish as before, and offers no Share", () => {
    expect(afterFinishHref(dish(), false)).toBe("/dishes/dsh_1");
    expect(offersShare(false, dish(), "usr_me")).toBe(false);
  });
});
