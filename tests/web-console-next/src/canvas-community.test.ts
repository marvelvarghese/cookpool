import * as React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasPostCard, FeedChoice, activityLabel, postSubline } from "@web-console-next/components/kitchen/community-canvas-ui";
import type { PostCard } from "@web-console-next/components/kitchen/community-posts";

// cookpool-canvas CV-14: Community is Community.dc.html.
const SRC = new URL("../../../apps/web-console-next/src", import.meta.url).pathname;
const read = (f: string) => readFileSync(`${SRC}/${f}`, "utf8");

const CARD: PostCard = {
  id: "pst_1",
  href: "/p/pst_1",
  author: { name: "Meera", meta: "@meerabakes · yesterday · Public", href: "/u/meerabakes", handle: "meerabakes", userId: "usr_m", initials: "M" },
  title: "Kheer",
  tile: { initial: "K", bg: "", fg: "" },
  recipeLine: null,
  tiles: [{ id: "size", value: "6 bowls", label: "size" }, { id: "time", value: "2h", label: "time" }],
  byline: "Meera · yesterday",
  caption: null,
  yum: { on: false, label: "12", count: 12 },
  comments: 0,
};

describe("Community (CV-14)", () => {
  it("draws the header, Feed | Activity and find people", () => {
    const ui = read("components/kitchen/community-canvas-ui.tsx");
    expect(ui).toContain('text-[24px] font-extrabold">Community<');
    expect(ui).toContain('aria-label="Find people"');
    expect(ui).toContain('{ value: "feed", label: "Feed" }');
    expect(read("components/kitchen/community-ui.tsx")).toContain('<CommunityPanes pane="feed"');
    expect(read("components/kitchen/community-activity-ui.tsx")).toContain('<CommunityPanes pane="activity"');
    expect(activityLabel(12)).toBe("Activity · 9+");
  });

  it("draws a post as the board: face, name, @handle, the dish as a food icon, the line, ♡ and Save recipe", () => {
    const out = renderToStaticMarkup(React.createElement(CanvasPostCard, { card: CARD, onLike: () => undefined, save: React.createElement("button", null, "Save recipe") }));
    expect(out).toContain(">Meera<");
    expect(out).toContain(">@meerabakes<");
    expect(out).toContain("data-food-hero=");
    expect(out).toContain('width="84"');
    expect(out).toContain(">Kheer<");
    expect(out).toContain(">6 bowls · 2h · yesterday · Public<");
    expect(out).toContain("♡");
    expect(out).toContain("rounded-[24px]");
    expect(out).toContain("Save recipe");
    expect(postSubline(CARD)).toBe("6 bowls · 2h · yesterday · Public");
  });

  it("keeps whose posts, report/mute/block, and Save recipe's copy", () => {
    expect(renderToStaticMarkup(React.createElement(FeedChoice, { tab: "discover" }))).toContain('href="/community"');
    const feed = read("components/kitchen/community-feed-ui.tsx");
    expect(feed).toContain("<PostMoreButton");
    expect(feed).toContain("<ReportSheet");
    expect(feed).toContain("SAVE_RECIPE");
    expect(feed).toContain("useCopyRecipe");
  });

  it("deleted the pre-canvas feed pieces", () => {
    const views = read("components/kitchen/community-post-views.tsx");
    expect(views).not.toContain("export function FeedTabs");
    expect(views).not.toContain("export function PostCardView");
    expect(read("components/kitchen/community-views.tsx")).not.toContain("export function CommunityHeader");
  });
});
