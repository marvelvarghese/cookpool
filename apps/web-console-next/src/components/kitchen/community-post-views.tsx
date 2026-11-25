"use client";

import * as React from "react";
import Link from "./link";
import { Bookmark, ChefHat, Heart, MessageCircle, Smile, UserPlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { ProfileFace } from "./community-views";
import { type StatTile } from "./community-posts";
import type { ActivityLine } from "./community-activity";

/**
 * Posts' parts as they draw (cookpool-community CM-6, the canvas's
 * `CommunityFeed`, `PostDetail`, `CommunityActivity`), from what was read: no
 * reads or writes, so each renders in tests. The screens put them over the
 * data.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The chosen stats: up to four tiles, value over label ("450 g" / "size"); on the page's ground (`onGround`) each is a card with its shadow, no border. */
export function StatTiles({ tiles, onGround = false }: { tiles: readonly StatTile[]; onGround?: boolean }) {
  if (tiles.length === 0) return null;
  return (
    <dl className="grid grid-cols-4 gap-1.5">
      {tiles.map((t) => (
        <div key={t.id} className={cn("flex min-w-0 flex-col-reverse rounded-xl px-2 py-1.5", onGround ? "bg-card shadow-cp-card" : "bg-background")}>
          <dt className="truncate text-xs font-normal text-muted-foreground">{t.label}</dt>
          <dd className="truncate text-[15px] font-medium tabular-nums">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Yum: a toggle with its count, in the accent when it's yours (a heart, as `RvCommunity` draws it). */
export function YumButton({ on, label, onClick, big = false }: { on: boolean; label: string; onClick: () => void; big?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium tabular-nums transition-colors",
        FOCUS,
        big && "px-3.5 text-[15px]",
        on ? "bg-cp-accent-tint text-cp-accent-text" : big ? "bg-secondary text-foreground hover:bg-accent" : "text-muted-foreground hover:bg-accent",
      )}
    >
      <Heart className={cn("h-[18px] w-[18px]", on && "fill-current")} strokeWidth={2.2} aria-hidden />
      {label}
    </button>
  );
}

const ACTIVITY_ICONS = { cooked: ChefHat, yum: Smile, comment: MessageCircle, follow: UserPlus, saved: Bookmark } as const;

/** One Activity line: the face, "**Meera and 11 others** said Yum to your Chicken curry", when, and its icon; a dot when new. */
export function ActivityLineView({ line, meId }: { line: ActivityLine; meId: string | null }) {
  const Icon = ACTIVITY_ICONS[line.icon];
  return (
    <li>
      <Link href={line.href} className={cn("flex min-h-16 items-center gap-3 px-3 py-2.5 hover:bg-accent", FOCUS)}>
        <ProfileFace userId={line.faceId} meId={meId} initials={line.faceName.trim().charAt(0).toUpperCase() || "?"} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="break-words text-[15px] font-normal leading-snug">
            <b className="font-medium">{line.who}</b> {line.what}
          </span>
          <span className="text-[13px] font-normal text-muted-foreground">{line.when}</span>
        </span>
        {line.unread ? <span aria-label="New" className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" /> : null}
        <Icon className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden />
      </Link>
    </li>
  );
}
