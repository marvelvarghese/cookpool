"use client";

import * as React from "react";
import Link from "./link";
import { Bookmark } from "lucide-react";
import { KS_SURFACE, KsChip, KsPushedScreen, KsSearch, KsSegmented } from "@/components/ks";
import type { ExploreSource } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { shareKey, sharePart } from "@/lib/transitions";
import { Skeleton } from "@/components/ui/skeleton";
import { CV_LINE, CV_ROW_SUB, CV_ROW_TITLE, CanvasLineTile, CanvasSwitchRow, cvRowButton } from "../canvas/kit";
import { foodIconFor } from "./food-icons";
import { recipeHref } from "./recipes";
import { EXPLORE_EMPTY_TEXT, EXPLORE_KINDS, EXPLORE_SOURCES, type ExploreKind, type ExploreRow } from "./explore";

/**
 * Explore's parts as they draw (cookpool-recipes RC-8, the canvas's
 * `Explore`), from what was read: no reads or writes, so each is rendered in
 * tests. `explore-ui.tsx` puts them together over the data.
 */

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
  onBack,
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
  /** Back (the screen's); without it the header has no back button. */
  onBack?: (() => void) | undefined;
}) {
  // The canvas's look (cookpool-canvas CV-17; the boards draw no Explore, so the nearest: the
  // Inbox board's pushed screen, Money's segmented switch, You's switch row, Kitchen's rows card).
  return (
    <KsPushedScreen
      title="Explore"
      subtitle={subtitle}
      onBack={onBack}
      noBack={!onBack}
      header={
        <div className="flex flex-col gap-2.5">
          <KsSegmented label="From" value={source} onChange={onSource} options={EXPLORE_SOURCES.map((o) => ({ id: o.id, label: o.label }))} />
          <KsSearch value={query} onChange={onQuery} placeholder="Dal, rice, eggs…" label="Search recipes" />
          <div role="group" aria-label="Kind" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5">
            {EXPLORE_KINDS.map((k) => (
              <KsChip key={k.id} active={kind === k.id} onClick={() => onKind(k.id)}>
                {k.label}
              </KsChip>
            ))}
          </div>
        </div>
      }
    >
    <div data-explore="canvas" className="mx-auto flex w-full max-w-[480px] flex-col gap-3">
      <div className={cn("rounded-2xl px-3.5", KS_SURFACE)}>
        <CanvasSwitchRow label="Only what I can make" sub="From every pantry you're in" checked={onlyCanMake} onChange={onOnlyCanMake} />
      </div>

      {loading && !rows ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-[62px] w-full rounded-2xl" />
          <Skeleton className="h-[62px] w-full rounded-2xl" />
        </div>
      ) : failed ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200/80 p-4 ks-dark:bg-[#121821] ks-dark:border-white/10">
          <p className={cn("text-muted-foreground", CV_ROW_SUB)}>Couldn&apos;t load these recipes.</p>
          {onReload ? (
            <button type="button" onClick={onReload} className={cvRowButton(false)}>
              Try again
            </button>
          ) : null}
        </div>
      ) : !rows || rows.length === 0 ? (
        <p className={cn("rounded-2xl px-4 py-6 text-center text-sm text-slate-500 ks-dark:text-slate-400", KS_SURFACE)}>{EXPLORE_EMPTY_TEXT}</p>
      ) : (
        <ul aria-label="Recipes" className={cn("rounded-2xl px-3.5 py-1", KS_SURFACE)}>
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
    </KsPushedScreen>
  );
}
