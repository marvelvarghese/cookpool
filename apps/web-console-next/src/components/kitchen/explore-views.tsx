"use client";

import * as React from "react";
import Link from "./link";
import { Bookmark, Compass, Search } from "lucide-react";
import type { ExploreSource } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { shareKey, sharePart } from "@/lib/transitions";
import { Skeleton } from "@/components/ui/skeleton";
import { CV_LINE, CV_ROW_SUB, CV_ROW_TITLE, CV_SCREEN_TITLE, CanvasLineTile, CanvasSegmented, CanvasSwitchRow, cvRowButton } from "../canvas/kit";
import { foodIconFor } from "./food-icons";
import { recipeHref } from "./recipes";
import { EXPLORE_EMPTY_TEXT, EXPLORE_HREF, EXPLORE_KINDS, EXPLORE_SOURCES, type ExploreKind, type ExploreRow } from "./explore";

/**
 * Explore's parts as they draw (cookpool-recipes RC-8, the canvas's
 * `Explore`), from what was read: no reads or writes, so each is rendered in
 * tests. `explore-ui.tsx` puts them together over the data.
 */

/** Explore, beside New recipe in the Cook hub's My recipes. */
export function ExploreButton() {
  return (
    <Link
      href={EXPLORE_HREF}
      className="flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-cp-accent-tint text-[15px] font-medium text-cp-accent-text transition-colors hover:bg-cp-accent-tint/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Compass className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
      Explore
    </Link>
  );
}

/** The 44 px bookmark: Save (outline), or filled once you have your copy — then it opens it. */
export function BookmarkButton({ name, savedId, saving, onSave }: { name: string; savedId: string | null; saving: boolean; onSave: () => void }) {
  const box = "cv-press grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (savedId) {
    return (
      <Link href={recipeHref(savedId)} aria-label={`Saved: open your copy of ${name}`} className={cn(box, "text-primary")}>
        <Bookmark className="h-5 w-5 fill-current" strokeWidth={2} aria-hidden />
      </Link>
    );
  }
  if (saving) {
    return (
      <span role="status" aria-label={`Saving ${name}`} className={cn(box, "text-primary")}>
        <Bookmark className="h-5 w-5 fill-current" strokeWidth={2} aria-hidden />
      </span>
    );
  }
  return (
    <button type="button" aria-label={`Save ${name}`} aria-pressed={false} onClick={onSave} className={cn(box, "text-muted-foreground")}>
      <Bookmark className="h-5 w-5" strokeWidth={2} aria-hidden />
    </button>
  );
}

/** Explore as it draws, from what was read (no reads or writes, so tests render it). */
export function ExploreView({
  source,
  subtitle,
  query,
  kind,
  onlyCanMake,
  rows,
  loading,
  failed,
  onReload,
  onSource,
  onQuery,
  onKind,
  onOnlyCanMake,
  renderSave,
  back,
}: {
  source: ExploreSource;
  subtitle: string;
  query: string;
  kind: ExploreKind;
  onlyCanMake: boolean;
  /** Null until the first list is read. */
  rows: readonly ExploreRow[] | null;
  loading: boolean;
  failed: boolean;
  onReload?: (() => void) | undefined;
  onSource: (source: ExploreSource) => void;
  onQuery: (q: string) => void;
  onKind: (kind: ExploreKind) => void;
  onOnlyCanMake: (on: boolean) => void;
  /** Each row's bookmark (the screen's, over the copy write). */
  renderSave?: ((row: ExploreRow) => React.ReactNode) | undefined;
  /** The back control (the screen's). */
  back?: React.ReactNode;
}) {
  // The canvas's look (cookpool-canvas CV-17; the boards draw no Explore, so the nearest: the
  // Inbox board's pushed screen, Money's segmented switch, You's switch row, Kitchen's rows card).
  return (
    <div data-explore="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-3">
      <header className="mb-1 flex items-center gap-3">
        {back ?? null}
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className={CV_SCREEN_TITLE}>Explore</h1>
          <p className={cn("cv-num truncate text-muted-foreground", CV_ROW_SUB)}>{subtitle}</p>
        </div>
      </header>

      <CanvasSegmented label="From" value={source} onChange={onSource} options={EXPLORE_SOURCES.map((o) => ({ value: o.id, label: o.label }))} />

      <label className="flex h-[54px] items-center gap-2.5 rounded-[18px] bg-card px-4 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
        <Search className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
        <span className="sr-only">Search recipes</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Dal, rice, eggs…"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div className="rounded-[22px] bg-card px-3.5">
        <CanvasSwitchRow label="Only what I can make" sub="From every pantry you're in" checked={onlyCanMake} onChange={onOnlyCanMake} />
      </div>

      <div role="group" aria-label="Kind" className="-mx-[var(--cp-gutter,18px)] flex gap-2 overflow-x-auto px-[var(--cp-gutter,18px)] pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {EXPLORE_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            aria-pressed={kind === k.id}
            onClick={() => onKind(k.id)}
            className={cn(
              "cv-press h-10 shrink-0 whitespace-nowrap rounded-[20px] px-4 text-[14px] font-extrabold",
              kind === k.id ? "bg-primary text-primary-foreground" : "bg-card text-foreground",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>

      {loading && !rows ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-[62px] w-full rounded-[22px]" />
          <Skeleton className="h-[62px] w-full rounded-[22px]" />
        </div>
      ) : failed ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[22px] bg-card p-4">
          <p className={cn("text-muted-foreground", CV_ROW_SUB)}>Couldn&apos;t load these recipes.</p>
          {onReload ? (
            <button type="button" onClick={onReload} className={cvRowButton(false)}>
              Try again
            </button>
          ) : null}
        </div>
      ) : !rows || rows.length === 0 ? (
        <p className="rounded-[22px] bg-card px-4 py-6 text-center text-[14px] font-semibold text-muted-foreground">{EXPLORE_EMPTY_TEXT}</p>
      ) : (
        <ul aria-label="Recipes" className="rounded-[22px] bg-card px-3.5 py-1">
          {rows.map((r, i) => (
            <li key={r.id} data-vt-card="" className={cn("flex items-center gap-1", i > 0 && "shadow-[inset_0_1px_0_hsl(var(--cp-line))]")}>
              <Link href={r.href} share={shareKey("recipe", r.id)} className={cn("cv-press min-w-0 flex-1", CV_LINE)}>
                <span {...sharePart("tile")} className="shrink-0">
                  <CanvasLineTile icon={foodIconFor(r.name)} />
                </span>
                <span className="min-w-0 flex-1">
                  <span {...sharePart("title")} className={cn("block truncate", CV_ROW_TITLE)}>{r.name}</span>
                  <span className={cn("cv-num block truncate text-muted-foreground", CV_ROW_SUB)}>{r.meta}</span>
                  <span className={cn("block truncate", CV_ROW_SUB, r.tone === "have" ? "text-[hsl(var(--cp-owed))]" : "text-[hsl(var(--cp-owe))]")}>{r.match}</span>
                </span>
              </Link>
              {renderSave ? renderSave(r) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
