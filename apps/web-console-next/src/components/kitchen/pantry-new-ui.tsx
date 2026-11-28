"use client";

import * as React from "react";
import Link from "./link";
import { usePathname, useSearchParams } from "next/navigation";
import { Plus, Refrigerator } from "lucide-react";
import type { PantryRef, ReachableItem } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "./data";
import { IconBubble, KCard, K_BUTTON, K_BUTTON_QUIET, K_SECTION } from "./kit";
import { FromYourGroups } from "./groups-cooked-ui";
import { useMemberNames, useMyRoles } from "./people-data";
import { usePantries, usePantryItems, useUsuals } from "./pantry-data";
import { useKitchenView } from "./kitchen-view";
import { scrollKitchenMain } from "./scroll-main";
import { usualFor } from "./quick-use";
import { PERSONAL_PANTRY, pantryChipLabel, pantryKey } from "./pantry";
import { useKitchenRouter } from "./transition-ui";
import { addItemHref, kitchenSplit, parseKitchenChip, parseOpenParam, parseShow, pantryRow, showParams, type KitchenChip, type PantryRow, type PantryShow } from "./pantry-list";
import { KitchenLogBar, kitchenTickAmount, pickable, useKitchenTicks, useLogPicks } from "./kitchen-tick-ui";
import type { PickLine } from "./kitchen-picks";
import { useCookSession } from "@/lib/cook-session-store";
import { sessionBarShows } from "./cook-session";
import { askName } from "./ask-before-use";
import { useRestock } from "./restock-data";
import { finishedRows, nameKeyOf, type FinishedRow } from "./restock";
import { useSayItShows } from "./say-it-data";
// The title switcher, Say it in the search, Always have per pantry and the shopping list (RV-21).
import { ALL_VIEW, parseView, shoppingCount, staplePantryOf, viewShow } from "./kitchen-staples";
import { useStapleActions, useStaples } from "./kitchen-staples-data";
import { FinishedToList, StaplesCard } from "./kitchen-staples-ui";
import { KitchenHeader, KitchenSearch } from "./canvas-kitchen-ui";
import { anchorOf, type CvAnchor } from "@/components/canvas/kit";
import { useSayIntoTicks } from "./kitchen-say-ui";
import { CookStrip, KitchenGrid, type GridTile } from "./kitchen-grid-ui";
import { AmountSheet } from "./amount-sheet-ui";
import { CookListSheet } from "./cook-list-sheet-ui";
import { ToBuySheet } from "./to-buy-sheet-ui";
import { sessionWithPicks, type CarriedPick } from "./kitchen-sheets";
import { cookSessions } from "@/lib/cook-session-store";
import { SESSION_PATH } from "./cook-session-path";
import { UpForGrabs } from "./up-for-grabs-ui";
import { TICK_EMPTY, tickWrite, usualUnitKey } from "./tick-row";
import { useCookNow } from "./recipes-data";
import { cookNowCounts } from "./cook-hub";
import { measureInputs, measuresOf } from "./measures";
import { useSetMeasures } from "./measures-data";
import { saveUsualUnit } from "@/lib/pantry-device";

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
 *
 * Since CV-5 (cookpool-canvas, the Main board's Kitchen): "Kitchen" over
 * "<pantry> ▾", which opens the Cook from sheet (the kept choice Home shares),
 * and the basket with its To buy count; one search with a round clear; the
 * cook strip; Up for grabs; then the three-across tiles, each with its dot,
 * its picked chip and, on All, its pantry. Nothing found reads "Nothing like
 * that in the kitchen".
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
  const ticks = useKitchenTicks();
  const logPicks = useLogPicks(ticks, { meId, names });
  const setMeasures = useSetMeasures();
  // The cooking bar (RC-6) sits where the Log button would: the button goes above it while it shows.
  const cookSession = useCookSession(meId);
  const sessionUp = sessionBarShows(pathname, cookSession);
  const restock = useRestock();
  const staples = useStaples();
  const stapleActions = useStapleActions();
  const { roles } = useMyRoles();
  const [now] = React.useState(() => new Date());
  const cookNow = useCookNow();
  const [sheetId, setSheetId] = React.useState<string | null>(null);
  // DK-3: the tapped tile, so the desktop amount popover sits beside it.
  const [sheetAnchor, setSheetAnchor] = React.useState<CvAnchor | null>(null);
  const [cookOpen, setCookOpen] = React.useState(false);
  // CV-6: the basket's To buy sheet, and the tray's "n picked", which shows only the picks.
  const [buyOpen, setBuyOpen] = React.useState(false);
  const [onlyPicked, setOnlyPicked] = React.useState(false);
  const router = useKitchenRouter();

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
    scrollKitchenMain(0);
  };

  const loaded = items.data?.items ?? null;
  const usualList = usuals.data;
  // CV-5: the board puts the pantry on its own line under each tile (on All), so the amount stays plain.
  const showFrom = (list?.length ?? 0) > 1 && show.kind !== "pantry";
  const rows: Row[] = React.useMemo(
    () => (loaded ?? []).map((item) => ({ ...pantryRow(item, { usual: usualFor(item.id, usualList), showPantry: false, meId, names, askName: askName(item, { names }) }), item })),
    [loaded, usualList, meId, names],
  );
  const searching = !sayMode && query.trim() !== "";
  const q = sayMode ? "" : query;
  const byId = React.useMemo(() => new Map(rows.map((r) => [r.id, r] as const)), [rows]);
  // Use first and Shelf (KC-10): one pantry or all, the chip, the search.
  const split = kitchenSplit(rows, { chip, pantry: view === ALL_VIEW ? null : view, query: q });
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
  const showingPicked = onlyPicked && pickedRows.length > 0;
  const gridRows = [...split.useFirst, ...split.shelf].filter((r) => !showingPicked || ticks.picked.has(r.id));
  const lowIds = new Set(split.useFirst.map((r) => r.id));
  const tiles: GridTile[] = gridRows.map((r) => {
    const a = kitchenTickAmount(r, ticks);
    const canPick = pickable(r, a);
    const from = showFrom ? (r.item.pantry.kind === "personal" ? "Mine" : pantryChipLabel(r.item.pantry)) : null;
    return { row: r, low: lowIds.has(r.id), pickable: canPick, chip: canPick && ticks.picked.has(r.id) ? `${a.number} ${a.word}` : null, from };
  });
  const canMake = cookNow.data ? cookNowCounts(cookNow.data).can : null;
  const sheetRow = sheetId ? byId.get(sheetId) ?? null : null;
  const closeBuy = React.useCallback(() => setBuyOpen(false), []);
  const closeCook = React.useCallback(() => setCookOpen(false), []);
  const closeAmount = React.useCallback(() => setSheetId(null), []);
  // "+ yogurt" on the cook list: onto your own To buy.
  const addNeed = (name: string) => {
    const p = staplePantryOf(staples.data, PERSONAL_PANTRY);
    if (p) void stapleActions.addToList(p, name);
  };
  // The tray's Cook (the board's): the picks go into a cooking session at their amounts.
  const cookPicks = () => {
    if (!meId) return;
    const picks: CarriedPick[] = pickedRows.map((r) => {
      const w = tickWrite(r.item, kitchenTickAmount(r, ticks)!);
      return { item: r.item, qtyMilli: w.qtyMilli, measure: w.measure ? { one: w.measure.measure.one, quantity: w.measure.quantity } : null };
    });
    cookSessions.write(meId, sessionWithPicks(cookSessions.read(meId), picks, new Date()));
    ticks.setPicked(() => new Set());
    setOnlyPicked(false);
    router.push(SESSION_PATH);
  };

  return (
    <div data-kitchen="screen" className="flex flex-col gap-2.5">
      {/* cookpool-steady SF-2: pin the kitchen switcher header and search while only the items scroll. */}
      <div data-kitchen="sticky-top" className="sticky top-0 z-20 -mx-[var(--cp-gutter,14px)] flex flex-col gap-2 bg-background px-[var(--cp-gutter,14px)] pb-1.5 pt-1.5">
        <KitchenHeader view={view} pantries={list ?? null} staples={staples.data} buyCount={listCount} onPick={choose} onBuy={() => setBuyOpen(true)} />
        <KitchenSearch
          inputRef={searchRef}
          value={sayMode ? said : query}
          busy={say.reading}
          onChange={(v) => {
            if (sayMode) setSaid(v);
            else {
              setQuery(v);
              setOpenId(null);
            }
          }}
          onClear={() => {
            if (sayMode) setSaid("");
            else setQuery("");
            searchRef.current?.focus();
          }}
          onKeyDown={(e) => {
            if (!sayMode) return;
            if (e.key === "Enter" && !say.reading) void say.go(said).then((ok) => ok && setSaid(""));
            if (e.key === "Escape") {
              setSayMode(false);
              setSaid("");
            }
          }}
          say={{
            shows: sayShows,
            on: sayMode,
            toggle: () => {
              setSayMode((m) => !m);
              setSaid("");
              setQuery("");
              window.setTimeout(() => searchRef.current?.focus(), 0);
            },
          }}
        />
      </div>
      <ToBuySheet open={buyOpen} onClose={closeBuy} />

      {searching ? null : <CookStrip can={canMake} onOpen={() => setCookOpen(true)} />}
      <CookListSheet open={cookOpen} onClose={closeCook} onNeed={addNeed} />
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
          {showingPicked ? (
            <button type="button" onClick={() => setOnlyPicked(false)} className="cv-press cv-num h-[34px] self-start rounded-[17px] bg-foreground px-3 text-[13px] font-bold text-background">
              Showing {pickedRows.length} picked {"\u00a0"}✕
            </button>
          ) : null}
          {tiles.length === 0 ? (
            <NothingShown show={{ kind: "all" }} query={q} />
          ) : (
            <section aria-label="In your kitchen" className="pt-1">
              <KitchenGrid tiles={tiles} onPick={(r, el) => { setSheetAnchor(el ? anchorOf(el) : null); setSheetId(r.id); }} />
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

      <KitchenLogBar
        lines={pickLines}
        onLog={() => {
          setOnlyPicked(false);
          logPicks(pickedRows);
        }}
        onShow={() => setOnlyPicked(true)}
        onCook={cookPicks}
        aboveSessionBar={sessionUp}
      />

      {/* TM-6: how much, in the item's own units; the box is the row's tick box, so the chip and Log agree. */}
      <AmountSheet
        open={sheetRow !== null}
        onClose={closeAmount}
        anchor={sheetAnchor}
        name={sheetRow?.name ?? ""}
        item={sheetRow?.item ?? null}
        amount={sheetRow ? kitchenTickAmount(sheetRow, ticks) : null}
        picked={sheetRow ? ticks.picked.has(sheetRow.id) : false}
        onBox={(next) => {
          if (!sheetRow) return;
          ticks.setBox(sheetRow.id, next);
          if (next.unit) saveUsualUnit(usualUnitKey(sheetRow.item), next.unit);
        }}
        onAddMeasure={
          sheetRow && !sheetRow.pending
            ? (input, id) => {
                const item = sheetRow.item;
                void setMeasures({ item, measures: [...measureInputs(measuresOf(item)), input] });
                ticks.setBox(sheetRow.id, { unit: id, typed: "" });
                saveUsualUnit(usualUnitKey(item), id);
              }
            : null
        }
        onRemoveMeasure={
          sheetRow && !sheetRow.pending
            ? (measure) => {
                const item = sheetRow.item;
                const nextMeasures = measuresOf(item).filter((m) => m.id !== measure.id);
                void setMeasures({ item, measures: measureInputs(nextMeasures) });
                const cur = ticks.boxes.get(sheetRow.id);
                if (cur?.unit === `m:${measure.one.toLowerCase()}`) ticks.setBox(sheetRow.id, { unit: null, typed: "" });
              }
            : null
        }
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

function NothingShown({ show, query }: { show: PantryShow; query: string }) {
  const q = query.trim();
  const text = q
    ? "Nothing like that in the kitchen"
    : show.kind === "soon"
      ? "Nothing to use soon"
      : show.kind === "low"
        ? "Nothing running low"
        : "Nothing here yet";
  // The board's no match: one centred muted line. An empty pantry keeps a quiet way to fill it.
  if (q) {
    return (
      <p role="status" className="p-[30px] text-center text-sm font-semibold text-muted-foreground">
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
