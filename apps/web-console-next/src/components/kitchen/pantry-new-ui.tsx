"use client";

import * as React from "react";
import Link from "./link";
import { usePathname, useSearchParams } from "next/navigation";
import { Plus, Refrigerator, Search } from "lucide-react";
import type { PantryRef, ReachableItem } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { useProfile } from "./data";
import { IconBubble, KCard, K_BUTTON, K_BUTTON_QUIET, K_SECTION } from "./kit";
import { RING } from "./new-home-parts-ui";
import { FromYourGroups } from "./groups-cooked-ui";
import { useMemberNames, useMyRoles } from "./people-data";
import { usePantries, usePantryItems, useUsuals } from "./pantry-data";
import { usualFor } from "./quick-use";
import { pantryChips, pantryKey } from "./pantry";
import { addItemHref, kitchenSplit, parseKitchenChip, parseOpenParam, parseShow, pantryRow, showParams, type KitchenChip, type PantryRow, type PantryShow } from "./pantry-list";
import { KitchenLogBar, kitchenTickAmount, pickable, useKitchenTicks, useLogPicks } from "./kitchen-tick-ui";
import type { PickLine } from "./kitchen-picks";
import { useCookSession } from "@/lib/cook-session-store";
import { sessionBarShows } from "./cook-session";
import { useMinWidth } from "./use-min-width";
import { askName } from "./ask-before-use";
import { useRestock } from "./restock-data";
import { finishedRows, nameKeyOf, type FinishedRow } from "./restock";
import { useSayItShows } from "./say-it-data";
// The title switcher, Say it in the search, Always have per pantry and the shopping list (RV-21).
import { ALL_VIEW, KITCHEN_VIEW_KEY, kitchenTitle, parseView, shoppingCount, staplePantryOf, switcherOptions, viewShow } from "./kitchen-staples";
import { useStapleActions, useStaples } from "./kitchen-staples-data";
import { FinishedToList, PantrySwitcher, ShoppingListLink, StaplesCard } from "./kitchen-staples-ui";
import { useSayIntoTicks } from "./kitchen-say-ui";
import { CookStrip, KitchenGrid, type GridTile } from "./kitchen-grid-ui";
import { AmountSheet } from "./amount-sheet-ui";
import { CookListSheet } from "./cook-list-sheet-ui";
import { UpForGrabs } from "./up-for-grabs-ui";
import { TICK_EMPTY } from "./tick-row";
import { useCookNow } from "./recipes-data";
import { cookNowCounts } from "./cook-hub";

type Row = PantryRow & { item: ReachableItem };

/**
 * The Pantry in the new frame (cookpool-pantry PN-5, design §1, §3, the
 * canvas's PantryNew). Top to bottom: "Pantry" with + Groceries; the search,
 * on phones too (`?q=` fills it, `?focus=1` focuses it);
 * the Now strip; the chips with their counts (`?filter=`, `?pantry=`); the
 * use-soon card; the sections; Finished this week (Add to list, then Undo);
 * and Always have. + Groceries opens the shopping run from the list (RV-24).
 *
 * Since RV-10 (the canvas's RvKitchen "Tick to log") every row is a tick
 * row: the name with its last use, the usual amount in grey with its unit,
 * and a tick. "Usual now · Morning" takes the Now strip's place. `?open=`
 * still shows (and scrolls to) the row it names.
 *
 * Since RV-13 (the board's "Tick to pick, Log once"): a tick only picks the
 * row, and one Log button above the tab bar logs every picked row with one
 * Undo. The list is flat — Usual now, then one section per pantry (each
 * group by its name, then yours as "Mine"), three rows and See all, with the
 * picked count on the right — never folding and never by kind.
 *
 * Since RV-21 (the board RvKitchenB): the title is the switcher — "Kitchen ▾"
 * (All) or "<pantry> ▾" opens a sheet of All kitchens and each pantry, kept
 * on the device. All is Usual now, then each pantry (three rows, and See all
 * switches to it) with its Always have; one pantry is all its rows ("Items")
 * and its Always have. The header has the shopping list with its count and
 * + Groceries (the shopping run). Say what you used is the ✦ inside the
 * search: Enter reads the sentence and ticks the rows it names. Use soon sits
 * in the rows (first, amber or red) with a stock bar under each name; the
 * filter chips and the Use soon strip are gone. Finished this week's button
 * adds the item to its pantry's shopping list. *
 * Since KC-10 (cookpool-kitchen-calm, the canvas's Kitchen board): the header
 * is the switcher, the list, a round Search (the field shows once it is
 * tapped, or with `?q=`) and a round + for Add item; + Groceries lives on the
 * shopping list. Under it the chips All · Use soon · Running low, then two
 * sections: Use first (due soon or past its date) and Shelf (the rest). Usual
 * now and the per-pantry sections are gone; one pantry keeps its Always have
 * under its rows.
 */
export function NewPantry() {
  const pathname = usePathname();
  const params = useSearchParams();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const pantries = usePantries();
  // Say what you used (cookpool-ai AI-7): since RV-21 the ✦ inside the search, when AI is available and the switch is on.
  const sayShows = useSayItShows();
  const items = usePantryItems("all");
  const usuals = useUsuals();
  const recentSlugs = useRecentGroupSlugs();
  const ticks = useKitchenTicks();
  const logPicks = useLogPicks(ticks, { meId, names });
  // The cooking bar (RC-6) sits where the Log button would: the button goes above it while it shows.
  const cookSession = useCookSession(meId);
  const wide = useMinWidth(900);
  const sessionUp = !wide && sessionBarShows(pathname, cookSession);
  const restock = useRestock();
  const staples = useStaples();
  const stapleActions = useStapleActions();
  const { roles } = useMyRoles();
  const [now] = React.useState(() => new Date());
  const cookNow = useCookNow();
  const [sheetId, setSheetId] = React.useState<string | null>(null);
  const [cookOpen, setCookOpen] = React.useState(false);

  const list = pantries.data;
  // The title's choice (RV-21): `?pantry=` on arrival, else what this device kept; `?filter=` still narrows All.
  const linked = parseShow(params?.get("filter"), params?.get("pantry"));
  const [kept, keep] = useKitchenView();
  const view = parseView(linked.kind === "pantry" ? linked.key : kept, list);
  const show: PantryShow = view === ALL_VIEW && linked.kind !== "pantry" ? linked : viewShow(view);
  const [query, setQuery] = React.useState(() => params?.get("q") ?? "");
  const [sayMode, setSayMode] = React.useState(false);
  const [said, setSaid] = React.useState("");
  const openItemId = parseOpenParam(params?.get("open"))?.itemId ?? null;
  const [, setOpenId] = React.useState<string | null>(openItemId);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const focus = params?.get("focus") === "1";
  // The board's chips (KC-10): `?filter=` on arrival, then this screen's choice.
  const [chip] = React.useState<KitchenChip>(() => parseKitchenChip(params?.get("filter")));

  // `?focus=1` and `?open=` are for arriving (Home's field, /use): used once, then dropped from the address.
  const dropParam = React.useCallback((name: string) => {
    const at = new URLSearchParams(window.location.search);
    if (!at.has(name)) return;
    at.delete(name);
    const qs = at.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, []);
  React.useEffect(() => {
    if (!focus) return;
    searchRef.current?.focus();
    dropParam("focus");
  }, [focus, dropParam]);
  React.useEffect(() => {
    if (openItemId) setOpenId(openItemId);
  }, [openItemId]);

  // Picking a pantry switches at once, is kept on the device and drops `?pantry=` / `?filter=` from the address.
  const choose = (next: string) => {
    keep(next);
    setOpenId(null);
    const qs = showParams({ kind: "all" }, new URLSearchParams(window.location.search)).toString();
    window.history.replaceState(window.history.state, "", `${pathname ?? "/pantry"}${qs ? `?${qs}` : ""}`);
    window.scrollTo({ top: 0 });
  };

  const loaded = items.data?.items ?? null;
  const usualList = usuals.data;
  const showPantry = (list?.length ?? 0) > 1 && show.kind !== "pantry";
  const rows: Row[] = React.useMemo(
    () => (loaded ?? []).map((item) => ({ ...pantryRow(item, { usual: usualFor(item.id, usualList), showPantry, meId, names, askName: askName(item, { names }) }), item })),
    [loaded, usualList, showPantry, meId, names],
  );
  const searching = !sayMode && query.trim() !== "";
  const q = sayMode ? "" : query;
  const byId = React.useMemo(() => new Map(rows.map((r) => [r.id, r] as const)), [rows]);
  const order = React.useMemo(() => (list ? pantryChips(list, recentSlugs).map((p) => p.key) : []), [list, recentSlugs]);
  // Use first and Shelf (KC-10): one pantry or all, the chip, the search.
  const split = kitchenSplit(rows, { chip, pantry: view === ALL_VIEW ? null : view, query: q });
  const options = list ? switcherOptions({ pantries: list, rows, staples: staples.data, view, order }) : [];
  const title = kitchenTitle(view, list);
  // What the Log button logs: the picked rows, in the order they were picked.
  const pickedRows = [...ticks.picked].flatMap((id) => {
    const r = byId.get(id);
    return r && pickable(r, kitchenTickAmount(r, ticks)) ? [r] : [];
  });
  const pickLines: PickLine[] = pickedRows.map((r) => {
    const a = kitchenTickAmount(r, ticks)!;
    return { id: r.id, name: r.name, number: a.number, word: a.word };
  });

  // Say what you used (RV-21): the read ticks the rows it names, with the amounts said.
  const sayRows = React.useMemo(() => new Map(rows.map((r) => [r.id, { item: r.item, pickable: pickable(r, kitchenTickAmount(r, ticks)) }] as const)), [rows, ticks]);
  const say = useSayIntoTicks({ rows: sayRows, setBox: ticks.setBox, setPicked: ticks.setPicked });

  // Finished this week (PN-6): "Add to list" puts the name on its pantry's shopping list (RV-21).
  const finished = finishedRows(restock.data, { show, query: q, now });
  const listedName = (pantry: PantryRef, name: string) => {
    const p = staplePantryOf(staples.data, pantryKey(pantry));
    const key = nameKeyOf(name);
    return !!p && (p.items.some((i) => nameKeyOf(i.name) === key) || p.staples.some((s) => s.status !== "ok" && nameKeyOf(s.name) === key));
  };
  const finishedSection =
    view === ALL_VIEW && !searching ? (
      <FinishedToList
        rows={finished}
        listed={(f: FinishedRow) => listedName(f.line.pantry, f.name)}
        onAdd={(f: FinishedRow) => {
          const p = staplePantryOf(staples.data, pantryKey(f.line.pantry));
          if (p) void stapleActions.addToList(p, f.name);
        }}
        onUndo={(f: FinishedRow) => {
          const p = staplePantryOf(staples.data, pantryKey(f.line.pantry));
          const key = nameKeyOf(f.name);
          const item = p?.items.find((i) => nameKeyOf(i.name) === key && !i.id.startsWith("pending:"));
          return p && item ? () => void stapleActions.removeFromList(p, item) : null;
        }}
      />
    ) : null;

  // The row `?open=` names, scrolled to once it is listed.
  const scrolled = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!openItemId || scrolled.current === openItemId || !byId.has(openItemId)) return;
    scrolled.current = openItemId;
    window.requestAnimationFrame(() => document.querySelector(`[data-row-id="${openItemId}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    dropParam("open");
  }, [openItemId, byId, dropParam]);

  // A pantry's Always have, under its rows; not while searching.
  const staplesFor = (key: string) => {
    if (searching) return null;
    const p = staplePantryOf(staples.data, key);
    if (!p) return null;
    const canEdit = p.owner.kind === "personal" || roles.get(p.owner.orgId) !== "viewer";
    return <StaplesCard pantry={p} meId={meId} names={names} canEdit={canEdit} />;
  };

  const loading = pantries.loading || items.loading || (!items.data && !items.error);
  const failed = !loading && (pantries.error || items.error || !list || !loaded);
  const nothingAnywhere = !loading && !failed && rows.length === 0 && view === ALL_VIEW;
  const listCount = shoppingCount(staples.data);

  // cookpool-masala TM-5: one grid, what to use first leading, then the rest.
  const gridRows = [...split.useFirst, ...split.shelf];
  const lowIds = new Set(split.useFirst.map((r) => r.id));
  const tiles: GridTile[] = gridRows.map((r) => {
    const a = kitchenTickAmount(r, ticks);
    const canPick = pickable(r, a);
    return { row: r, low: lowIds.has(r.id), pickable: canPick, chip: canPick && ticks.picked.has(r.id) ? `${a.number} ${a.word}` : null };
  });
  const canMake = cookNow.data ? cookNowCounts(cookNow.data).can : null;
  const sheetRow = sheetId ? byId.get(sheetId) ?? null : null;

  return (
    <div className="space-y-4 min-[900px]:max-w-[760px]">
      <header className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <PantrySwitcher title={title} options={options} onPick={choose} />
        </div>
        <ShoppingListLink count={listCount} />
      </header>

      <div className={cn("flex min-h-[52px] items-center gap-2.5 rounded-[18px] pr-1 shadow-cp-card focus-within:ring-2 focus-within:ring-ring", sayMode ? "bg-cp-accent-tint pl-4" : "bg-card pl-3.5")}>
        {sayMode ? null : <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
        <label htmlFor="kitchen-field" className="sr-only">
          {sayMode ? "Say what you used, Cookpool AI" : "Find in your kitchen"}
        </label>
        <input
          id="kitchen-field"
          ref={searchRef}
          type={sayMode ? "text" : "search"}
          value={sayMode ? said : query}
          onChange={(e) => {
            if (sayMode) setSaid(e.target.value);
            else {
              setQuery(e.target.value);
              setOpenId(null);
            }
          }}
          onKeyDown={(e) => {
            if (!sayMode) return;
            if (e.key === "Enter" && !say.reading) void say.go(said).then((ok) => ok && setSaid(""));
            if (e.key === "Escape") {
              setSayMode(false);
              setSaid("");
            }
          }}
          placeholder={sayMode ? "Say what you used" : "Find in the kitchen"}
          aria-busy={say.reading || undefined}
          autoComplete="off"
          enterKeyHint={sayMode ? "go" : "search"}
          className={cn("h-11 min-w-0 flex-1 bg-transparent text-base font-normal text-foreground outline-none", sayMode ? "placeholder:text-cp-accent-text" : "placeholder:text-muted-foreground")}
        />
        {sayShows ? (
          <button
            type="button"
            aria-pressed={sayMode}
            aria-label="Say what you used"
            onClick={() => {
              setSayMode((m) => !m);
              setSaid("");
              setQuery("");
              window.setTimeout(() => searchRef.current?.focus(), 0);
            }}
            className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[14px]", sayMode ? "bg-primary text-primary-foreground" : "text-cp-accent-text", RING)}
          >
            <Sparkle on={sayMode} />
          </button>
        ) : null}
      </div>

      {searching ? null : <CookStrip can={canMake} onOpen={() => setCookOpen(true)} />}
      <CookListSheet open={cookOpen} onOpenChange={setCookOpen} />
      {searching ? null : <UpForGrabs meId={meId} names={names} />}

      {loading ? (
        <PantrySkeleton />
      ) : failed ? (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm font-normal text-muted-foreground">Couldn&apos;t load your kitchen. {(pantries.error ?? items.error)?.message ?? ""}</p>
          <Button
            variant="outline"
            className={K_BUTTON_QUIET}
            onClick={() => {
              pantries.reload();
              items.reload();
            }}
          >
            Try again
          </Button>
        </KCard>
      ) : nothingAnywhere ? (
        <>
          <EmptyPantries />
          {finishedSection}
        </>
      ) : (
        <>
          {tiles.length === 0 ? (
            <NothingShown show={{ kind: "all" }} query={q} where={view === ALL_VIEW ? null : title} />
          ) : (
            <section aria-label="In your kitchen" className="pt-1">
              <KitchenGrid tiles={tiles} onPick={(r) => setSheetId(r.id)} />
            </section>
          )}

          {/* One pantry's Always have, under its items (RV-21). */}
          {view !== ALL_VIEW ? staplesFor(view) : null}

          {/* Finished this week (PN-6), on All. */}
          {finishedSection}

          {/* Your groups cooked (cookpool-home HM-3), on All. */}
          {view === ALL_VIEW && !searching ? <FromYourGroups meId={meId} names={names} /> : null}

          {items.data?.truncated ? <p className="text-[13px] font-normal text-muted-foreground">Showing the first 1,000 items.</p> : null}
        </>
      )}

      <KitchenLogBar lines={pickLines} onLog={() => logPicks(pickedRows)} aboveSessionBar={sessionUp} />

      {/* TM-6: how much, in the item's own units; the box is the row's tick box, so the chip and Log agree. */}
      <AmountSheet
        open={sheetRow !== null}
        onOpenChange={(o) => {
          if (!o) setSheetId(null);
        }}
        name={sheetRow?.name ?? ""}
        left={sheetRow?.levelText ?? ""}
        item={sheetRow?.item ?? null}
        amount={sheetRow ? kitchenTickAmount(sheetRow, ticks) : null}
        picked={sheetRow ? ticks.picked.has(sheetRow.id) : false}
        onBox={(next) => sheetRow && ticks.setBox(sheetRow.id, next)}
        onPick={() => {
          if (!sheetRow) return;
          const id = sheetRow.id;
          ticks.setPicked((p) => new Set(p).add(id));
          setSheetId(null);
        }}
        onRemove={() => {
          if (!sheetRow) return;
          const id = sheetRow.id;
          ticks.setPicked((p) => {
            const next = new Set(p);
            next.delete(id);
            return next;
          });
          ticks.setBox(id, TICK_EMPTY);
          setSheetId(null);
        }}
      />
    </div>
  );
}

/** The board's sparkle, filled while Say what you used is on. */
function Sparkle({ on }: { on: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </svg>
  );
}

/** The device's kept choice of pantry (RV-21), "all" until one is picked. */
function useKitchenView(): [string, (next: string) => void] {
  const [value, setValue] = React.useState<string>(ALL_VIEW);
  React.useEffect(() => {
    try {
      const kept = window.localStorage.getItem(KITCHEN_VIEW_KEY);
      if (kept) setValue(kept);
    } catch {
      // Storage blocked: All.
    }
  }, []);
  const keep = React.useCallback((next: string) => {
    setValue(next);
    try {
      window.localStorage.setItem(KITCHEN_VIEW_KEY, next);
    } catch {
      // Storage blocked: kept for this visit only.
    }
  }, []);
  return [value, keep];
}

function NothingShown({ show, query, where = null }: { show: PantryShow; query: string; where?: string | null }) {
  const q = query.trim();
  const text = q
    ? `Nothing called “${q}”${where ? ` in ${where}` : ""}`
    : show.kind === "soon"
      ? "Nothing to use soon"
      : show.kind === "low"
        ? "Nothing running low"
        : "Nothing here yet";
  // The board's no match: one centred muted line. An empty pantry keeps a quiet way to fill it.
  if (q) {
    return (
      <p role="status" className="px-1 py-[18px] text-center text-[15px] font-normal text-muted-foreground">
        {text}
      </p>
    );
  }
  return (
    <KCard className="flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="min-w-0 text-[15px] font-normal text-muted-foreground">{text}</p>
      {show.kind === "pantry" ? (
        <Button asChild variant="ghost" className={K_BUTTON_QUIET}>
          <Link href={addItemHref(show)}>
            <Plus aria-hidden />
            Groceries
          </Link>
        </Button>
      ) : null}
    </KCard>
  );
}

function EmptyPantries() {
  return (
    <KCard className="flex flex-col items-center px-6 py-10 text-center">
      <IconBubble icon={Refrigerator} className="h-14 w-14" />
      <h2 className={cn(K_SECTION, "mt-4")}>Nothing in your kitchen yet</h2>
      <Button asChild className={cn(K_BUTTON, "mt-4")}>
        <Link href="/pantry/new">
          <Plus aria-hidden />
          Add groceries
        </Link>
      </Button>
    </KCard>
  );
}

function PantrySkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="flex gap-2">
        <Skeleton className="h-[76px] w-28 rounded-2xl" />
        <Skeleton className="h-[76px] w-28 rounded-2xl" />
        <Skeleton className="h-[76px] w-28 rounded-2xl" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-11 w-16 rounded-full" />
        <Skeleton className="h-11 w-28 rounded-full" />
        <Skeleton className="h-11 w-28 rounded-full" />
      </div>
      <Skeleton className="h-40 w-full rounded-cp-card" />
    </div>
  );
}
