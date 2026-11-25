"use client";

// Money-native MY-10: Start from Spliteco. One row on Add group opens a
// searchable list of the person's Spliteco groups. On the canvas kit since
// cookpool-canvas CV-17 (the boards draw no picker, so the nearest: Explore's
// search, the rows card with its hairlines, the Inbox board's row button).

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SplitecoGroupSummary } from "@saas/contracts/spliteco";
import { cn } from "@/lib/cn";
import { qk } from "@/lib/query";
import { appConfig } from "@/lib/app-config";
import { CV_LABEL, CV_LINE, CanvasLineTile, CanvasNote, CanvasRowsList, cvRowButton } from "../canvas/kit";
import { useSession } from "@/lib/session";
import {
  isAdded,
  pickerSubtitle,
  peopleCount,
  pickableGroups,
  recencyOrder,
  searchGroups,
  startFromSpliteco,
  type StartFromSpliteco,
} from "./money-start-from-spliteco";


// ── data ────────────────────────────────────────────────────

const addedKey = (): string => `${appConfig().storagePrefix}.added-from-spliteco`;

function readAdded(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(addedKey()) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

/** Remember that a Spliteco group became a Cookpool group, so the picker marks it Added from now on. */
export function recordAddedFromSpliteco(groupId: string): void {
  try {
    const next = [...new Set([...readAdded(), groupId])];
    window.localStorage.setItem(addedKey(), JSON.stringify(next));
  } catch {
    /* a hint only: the row just stays pickable */
  }
}

/** The person's Spliteco groups, newest activity first, and which are already added. */
export function useSplitecoGroupsForPicker(enabled = true) {
  const { client } = useSession();
  const groups = useQuery({
    queryKey: qk.moneyGroups(),
    queryFn: async () => (await client.spliteco.groups()).groups,
    enabled,
  });
  const activity = useQuery({
    queryKey: ["money", "recent-activity"],
    queryFn: async () => recencyOrder((await client.spliteco.activity()).entries),
    enabled,
  });
  const [addedIds] = React.useState<string[]>(() => (typeof window === "undefined" ? [] : readAdded()));
  return {
    groups: pickableGroups(groups.data ?? []),
    recent: activity.data ?? [],
    addedIds,
    loading: groups.isLoading,
    error: groups.isError,
    refetch: groups.refetch,
  };
}

/** Reads a picked group's people and currencies and maps them to Add group's fields. */
export function usePickSplitecoGroup(meId: string | null) {
  const { client } = useSession();
  const qc = useQueryClient();
  return React.useCallback(
    async (group: SplitecoGroupSummary): Promise<StartFromSpliteco> => {
      const detail = await qc.fetchQuery({ queryKey: qk.moneyGroup(group.id), queryFn: () => client.spliteco.group(group.id) });
      return startFromSpliteco(detail, meId);
    },
    [client, qc, meId],
  );
}

// ── the row on Add group ────────────────────────────────────

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const CHEVRON = (
  <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted-foreground">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** The one row above Name: a white card (radius 22), a 12/800 muted label over the 15/800 value. Picked, it names the group and offers Change. */
export function StartFromSplitecoRow({ picked, onOpen }: { picked: { name: string; people: number } | null; onOpen: () => void }) {
  return (
    <button type="button" data-row="start-from-spliteco" onClick={onOpen} className={cn("cv-press flex min-h-[62px] w-full items-center gap-3 rounded-[22px] bg-card px-4 text-left", FOCUS)}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[12px] font-extrabold text-muted-foreground">Start from Spliteco</span>
        <span className="truncate text-[15px] font-extrabold">{picked ? picked.name : "Pick a group"}</span>
      </span>
      {picked ? <span className="text-[13px] font-extrabold text-primary">Change</span> : CHEVRON}
    </button>
  );
}

// ── the list ────────────────────────────────────────────────

function Row({ group, added, onPick }: { group: SplitecoGroupSummary; added: boolean; onPick: (g: SplitecoGroupSummary) => void }) {
  return (
    <li>
      <button
        type="button"
        role="option"
        aria-selected={false}
        aria-disabled={added}
        disabled={added}
        data-group={group.id}
        data-added={added ? "true" : "false"}
        onClick={() => onPick(group)}
        className={cn("cv-press", CV_LINE, FOCUS, "focus-visible:ring-inset", added && "opacity-60")}
      >
        <CanvasLineTile initial={group.name} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-extrabold">{group.name}</span>
          <span data-subtitle="" className="cv-num truncate text-[12px] font-semibold text-muted-foreground">{added ? peopleCount(group.memberCount) : pickerSubtitle(group)}</span>
        </span>
        {added ? <span data-added-tag="" className="text-[13px] font-bold text-muted-foreground">Added</span> : CHEVRON}
      </button>
    </li>
  );
}

export interface SplitecoGroupPickerProps {
  groups: readonly SplitecoGroupSummary[];
  /** Group ids, most recent activity first. */
  recent: readonly string[];
  addedIds: readonly string[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onPick: (group: SplitecoGroupSummary) => void;
  onClose: () => void;
}

/**
 * The searchable list of the person's Spliteco groups, inside the Add group
 * sheet: Back to the form, the search, Recent then All groups. Added ones are
 * shown, muted, and cannot be picked.
 */
export function SplitecoGroupPicker({ groups, recent, addedIds, loading, error, onRetry, onPick, onClose }: SplitecoGroupPickerProps) {
  const [query, setQuery] = React.useState("");
  const shown = searchGroups(groups, query, recent);
  const searching = query.trim() !== "";
  const recentSet = new Set(recent);
  const recents = searching ? [] : shown.filter((g) => recentSet.has(g.id));
  const others = searching ? shown : shown.filter((g) => !recentSet.has(g.id));
  const list = (items: SplitecoGroupSummary[]) => (
    <div role="listbox" aria-label="Spliteco groups">
      <CanvasRowsList>
        {items.map((g) => (
          <Row key={g.id} group={g} added={isAdded(g, addedIds)} onPick={onPick} />
        ))}
      </CanvasRowsList>
    </div>
  );
  return (
    <div data-picker="" className="flex min-h-0 flex-1 flex-col gap-3">
      <button type="button" onClick={onClose} className={cn("cv-press self-start text-[13px] font-extrabold text-primary min-h-11", FOCUS)}>
        ‹ Back to Add group
      </button>
      <label className="flex h-[54px] items-center gap-2.5 rounded-[18px] bg-card px-4 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
        <svg aria-hidden="true" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${groups.length} groups`}
          aria-label="Search groups"
          className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        {error ? (
          <div role="alert">
            <CanvasNote action={onRetry ? <button type="button" onClick={onRetry} className={cvRowButton(false)}>Try again</button> : undefined}>Couldn&apos;t load your Spliteco groups.</CanvasNote>
          </div>
        ) : loading ? (
          <div aria-busy="true" className="text-[13px] font-semibold text-muted-foreground">Loading…</div>
        ) : shown.length === 0 ? (
          <div data-empty="">
            <CanvasNote>{searching ? "No group by that name." : "No Spliteco groups yet."}</CanvasNote>
          </div>
        ) : (
          <>
            {recents.length > 0 ? <section className="flex flex-col gap-2"><h3 className={cn(CV_LABEL, "uppercase")}>Recent</h3>{list(recents)}</section> : null}
            {others.length > 0 ? <section className="flex flex-col gap-2">{searching ? null : <h3 className={cn(CV_LABEL, "uppercase")}>All groups</h3>}{list(others)}</section> : null}
          </>
        )}
      </div>
    </div>
  );
}
