"use client";

import * as React from "react";
import type { MyGroupBalance } from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { isOffline } from "@/lib/connection";
import { useRecentGroupSlugs } from "@/lib/recent-groups";
import { cookSessions } from "@/lib/cook-session-store";
import { CanvasPanel } from "@/components/canvas/kit";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CLOSE_44, K_BUTTON } from "./kit";
import { FoodIcon } from "./food-icon-ui";
import { foodIconFor, groupIconFor } from "./food-icons";
import { useBack } from "./back-ui";
import { useMemberNames, useMyBalances } from "./people-data";
import { useMembersOf } from "./pantry-data";
import { PantryPanel } from "./dish-maker-ui";
import { JUST_ME, MAX_DISH_INGREDIENTS, dishTotals, shareOptions } from "./dish-maker";
import { shortMoney, shownSuggestions } from "./from-before";
import { useRecipes } from "./from-before-data";
import { useCancelAsk, useCookAsk, useSessionAsks } from "./ask-data";
import { useFinishSession, useFreshTakes } from "./cook-session-data";
import { StepsCard, useNow } from "./cook-session-ui";
import { useKitchenRouter } from "./transition-ui";
import { useMinWidth } from "./use-min-width";
import {
  FINISH_OFFLINE_TEXT,
  SESSION_PARENT,
  addBoughtLine,
  addItemLine,
  fillFromBefore,
  finishEaters,
  finishPlan,
  finishSaveSwitch,
  includedLines,
  isEmptySession,
  postToOf,
  sessionCurrency,
  sessionDishLines,
  sessionLineView,
  setName,
  setPostTo,
  stepEater,
  stepLine,
  stepsTitle,
  toggleStep,
  withLineAsk,
  type CookSession,
  type FinishOutcome,
  type SessionLineView,
} from "./cook-session";
import { SERVED_BY, SPLIT_CHOICES, cookPostLabel, eachText, everyone, pickServing, servingFor, sessionDish, stepMakes, whoAteDone, whoAteText, withDish } from "./canvas-cook";
import { servingAmount, servingText } from "./dish";
import { postedText } from "./canvas-dish";

/**
 * The dish page (cookpool-canvas CV-7, exactly the Main board's cook morph)
 * at `/cook/session`: what Kitchen's tray carries over (CV-6), a recipe's
 * lines, or a blank dish. The white header (Back, Save recipe, the dish's
 * icon, its name, Cook again), Cost · Makes · Each, Served by, IN THE DISH
 * with a stepper per line and + From pantry, then Share with, How to split
 * and Who ate how much, and the sticky Cook & post. Every change is the
 * draft's (`cook-session.ts`, kept on the device); the dish page's own
 * choices are `canvas-cook.ts`'s. Posting is the session's Finish, and lands on the posted dish's page (CV-8).
 */
export function CanvasCook({ meId, session, onLeave, onFinished }: { meId: string; session: CookSession; onLeave: () => void; onFinished: (out: FinishOutcome & { ok: true }) => void }) {
  const router = useKitchenRouter();
  const wide = useMinWidth(1024);
  const minimize = useBack();
  const now = useNow(1000);
  const balances = useMyBalances();
  const groups = balances.data?.groups ?? NO_GROUPS;
  const recentSlugs = useRecentGroupSlugs();
  const save = React.useCallback((change: (s: CookSession) => CookSession) => cookSessions.update(meId, change), [meId]);
  const finish = useFinishSession();

  const [sheet, setSheet] = React.useState<"group" | "people" | "add" | null>(null);
  const [stepsOpen, setStepsOpen] = React.useState(false);
  const [alert, setAlert] = React.useState<string | null>(null);
  const [flagged, setFlagged] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [discarding, setDiscarding] = React.useState(false);

  // A blank session opened a while ago and never touched starts its clock now.
  React.useEffect(() => {
    if (isEmptySession(session)) save((s) => (isEmptySession(s) ? { ...s, startedAt: new Date().toISOString() } : s));
    // Once, as the screen opens.
  }, []);
  // The items it takes from, read as you cook; ask before use (PN-9) and its answers.
  useFreshTakes(session, save);
  useSessionAsks(session, save);
  const cookAsk = useCookAsk(meId, save);
  const cancelAsk = useCancelAsk();
  const cancelLineAsk = (key: string) => {
    const a = session.lines.find((l) => l.key === key)?.ask;
    if (!a) return;
    save((s) => withLineAsk(s, key, null));
    void cancelAsk({ id: a.id, orgId: a.orgId });
  };

  const d = sessionDish(session, meId);
  const setDish = (change: Partial<typeof d>) => save((s) => withDish(s, meId, change));
  const postTo = postToOf(session, groups, recentSlugs);
  const shared = postTo !== JUST_ME;
  const group = shared ? (groups.find((g) => g.orgId === postTo) ?? null) : null;
  const members = useMembersOf(shared ? postTo : null);
  const names = useMemberNames(members.data);
  const roster = React.useMemo(() => (members.data ? members.data.map((m) => m.subjectId) : null), [members.data]);

  const lines = includedLines(session, "all");
  const dishLines = sessionDishLines(lines);
  const currency = sessionCurrency(session, group?.currency ?? null);
  const totals = dishTotals({ lines: dishLines, extrasMinor: 0, portionsHalf: d.portionsHalf, meId, currency });
  const views = session.lines.map((l) => sessionLineView(l, { meId, names, now }));
  const serving = servingFor(d.servingWord);
  const sw = finishSaveSwitch(session);
  const who = whoAteText(d);
  const canPost = session.name.trim() !== "" && session.lines.length > 0;

  // Cook again (SM-9): dishes cooked before, narrowed by the name as it is typed; a blank dish only.
  const blank = session.recipeId === null;
  const before = useRecipes("", blank);
  const again = blank ? shownSuggestions(before.data, session.name, true).slice(0, 3) : [];

  const point = (key: string | null) => {
    setFlagged(key);
    if (!key) return;
    window.requestAnimationFrame(() => document.getElementById(lineId(key))?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  const post = async () => {
    if (busy || !canPost) return;
    setFlagged(null);
    // Posting needs signal (design §4.1): offline it says so, and the session stays.
    if (isOffline()) return setAlert(FINISH_OFFLINE_TEXT);
    setAlert(null);
    const letClaim = shared && d.mode === "claim";
    const planned = finishPlan(
      session,
      { unticked: "all", postTo, halves: d.halves, roster, meId, save: d.save && sw !== null, newSwitch: true, portionsHalf: d.portionsHalf, servingWord: d.servingWord, letClaim },
      { groups },
    );
    if (!planned.ok) {
      setAlert(planned.problem.message);
      point(planned.problem.lineKey);
      return;
    }
    setBusy(true);
    const saving = d.save && sw !== null;
    // Posting lands on the dish page with the board's toast (CV-8).
    const out = await finish(planned.plan, group?.name ?? null, (dish, r) => postedText({ name: dish.name, groupName: group?.name ?? null, shared: dish.orgId !== null, recipeSaved: saving && r.recipeError === null }));
    setBusy(false);
    if (out.ok) return onFinished(out);
    setAlert(out.message);
    if (out.kind === "refused") point(out.lineKey);
  };

  const discard = () => {
    onLeave();
    cookSessions.clear(meId);
    router.replace(SESSION_PARENT);
  };

  const share = shareOptions(groups, { recentSlugs, currency: dishLines.length > 0 ? currency : null, limit: 8 });
  const eaters = shared && roster ? finishEaters({ roster, meId, halves: d.halves, totalMinor: totals.totalMinor, names }).rows : [];
  const [pq, setPq] = React.useState("");
  const shownEaters = eaters.filter((e) => !pq.trim() || e.label.toLowerCase().includes(pq.trim().toLowerCase()));
  const stack = eaters.filter((e) => e.half > 0).slice(0, 4);

  const head = (
    <>
        {/* header */}
        <div className={cn(wide ? "rounded-[32px]" : "rounded-b-[32px]", "bg-card px-5 pb-5 pt-4")}>
          <div className="flex items-center justify-between">
            <button type="button" onClick={minimize} aria-label="Back" className="cv-press flex h-11 w-11 items-center justify-center rounded-full bg-background">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            {sw ? (
              <button
                type="button"
                role="switch"
                aria-checked={d.save}
                onClick={() => setDish({ save: !d.save })}
                className="cv-press flex h-10 items-center gap-2 rounded-[20px] bg-background pl-3.5 pr-2 text-[13px] font-extrabold"
              >
                Save recipe
                <span className={cn("relative h-[26px] w-10 rounded-[13px] transition-colors duration-300", d.save ? "bg-cp-accent" : "bg-cp-line")}>
                  <span className={cn("absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-card transition-transform duration-[400ms] ease-[cubic-bezier(.3,1.35,.5,1)]", d.save && "translate-x-5")} />
                </span>
              </button>
            ) : null}
          </div>
          <div className="mt-1.5 flex flex-col items-center">
            <FoodIcon className="cv-float" name={foodIconFor(session.name || "pot")} size={62} tile={92} />
            <input
              value={session.name}
              onChange={(e) => {
                const name = e.target.value;
                save((s) => setName(s, name));
              }}
              maxLength={140}
              placeholder="What are you making?"
              aria-label="Dish name"
              autoComplete="off"
              className="mt-3 w-full border-0 bg-transparent text-center text-2xl font-extrabold text-foreground outline-none placeholder:text-muted-foreground"
            />
            {again.length > 0 ? (
              <div className="mt-2 flex flex-wrap justify-center gap-1.5" aria-label="Cook again">
                {again.map((r) => (
                  <button key={r.name} type="button" onClick={() => save((s) => fillFromBefore(s, r, { groups }))} className="cv-press h-[30px] rounded-[15px] bg-background px-3 text-xs font-bold">
                    {r.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

    </>
  );
  const leftCol = (
    <>
          {/* Cost · Makes · Each */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-[20px] bg-card p-3 text-center">
              <div className="text-[11px] font-extrabold text-muted-foreground">COST</div>
              <div className="cv-num mt-0.5 text-lg font-extrabold">{shortMoney(totals.totalMinor, currency)}</div>
            </div>
            <div role="group" aria-label="Makes" className="flex flex-col items-center rounded-[20px] bg-card p-1.5">
              <div className="mt-1.5 text-[11px] font-extrabold text-muted-foreground">MAKES</div>
              <div className="flex items-center gap-0.5">
                <button type="button" aria-label="One portion fewer" onClick={() => setDish({ portionsHalf: stepMakes(d.portionsHalf, -1) })} className="cv-press h-8 w-8 text-xl font-bold text-primary">
                  −
                </button>
                <span key={d.portionsHalf} aria-live="polite" className="cv-num cv-bump min-w-[26px] text-center text-lg font-extrabold">
                  {servingText(d.portionsHalf, serving)}
                </span>
                <button type="button" aria-label="One portion more" onClick={() => setDish({ portionsHalf: stepMakes(d.portionsHalf, 1) })} className="cv-press h-8 w-8 text-xl font-bold text-primary">
                  +
                </button>
              </div>
            </div>
            <div className="rounded-[20px] bg-card p-3 text-center">
              <div className="text-[11px] font-extrabold text-muted-foreground">EACH</div>
              <div className="cv-num mt-0.5 text-lg font-extrabold text-primary">{eachText(totals.totalMinor, currency, d)}</div>
            </div>
          </div>

          {/* Served by (TM-10) */}
          <div className="flex items-center gap-2.5">
            <span className="whitespace-nowrap text-xs font-extrabold text-muted-foreground">SERVED BY</span>
            <div role="radiogroup" aria-label="Served by" className="flex flex-1 gap-[3px] rounded-[14px] bg-cp-line p-1">
              {SERVED_BY.map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={d.servingWord === w}
                  onClick={() => setDish(pickServing(d, w))}
                  className={cn(
                    "h-[34px] flex-1 rounded-[10px] text-xs font-extrabold transition-colors duration-300",
                    d.servingWord === w ? "bg-card text-foreground shadow-[0_2px_8px_rgba(0,0,0,.08)]" : "text-muted-foreground",
                  )}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {/* ingredients */}
          <section aria-label="Ingredients">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="cv-num text-[13px] font-extrabold text-muted-foreground">IN THE DISH · {session.lines.length}</h2>
              <button type="button" onClick={() => router.push(KITCHEN)} className="cv-press h-8 rounded-xl bg-cp-accent-tint px-3 text-[13px] font-extrabold text-primary">
                + From pantry
              </button>
            </div>
            <ul className="flex flex-col gap-2">
              {views.map((v) => (
                <CookLine
                  key={v.key}
                  view={v}
                  flagged={flagged === v.key}
                  onStep={(delta) => {
                    setFlagged(null);
                    save((s) => stepLine(s, v.key, delta));
                  }}
                  onAsk={() => cookAsk(session, v.key, v.ask?.who ?? "the buyer")}
                  onCancelAsk={() => cancelLineAsk(v.key)}
                />
              ))}
              {session.lines.length === 0 ? (
                <li>
                  <button type="button" onClick={() => router.push(KITCHEN)} className="cv-press h-[72px] w-full rounded-[20px] bg-card text-sm font-bold text-muted-foreground">
                    Pick ingredients from the pantry
                  </button>
                </li>
              ) : null}
            </ul>
            <button type="button" aria-haspopup="dialog" onClick={() => setSheet("add")} className="mt-2 min-h-11 w-full text-[13px] font-bold text-muted-foreground">
              Search every pantry, or bought it just now?
            </button>
          </section>

    </>
  );
  const rightCol = (
    <>
          {/* who's eating: two rows, lists open in a sheet */}
          <div className="rounded-[24px] bg-card px-3.5 py-1">
            <button type="button" aria-haspopup="dialog" onClick={() => setSheet("group")} className="cv-press flex h-[60px] w-full items-center gap-3 text-left">
              <span className="flex-1">
                <span className="block text-xs font-extrabold text-muted-foreground">SHARE WITH</span>
                <span className="block text-base font-extrabold">{shared ? (group?.name ?? "A group") : "Just me"}</span>
              </span>
              <Chevron />
            </button>
            {shared ? (
              <>
                <div role="radiogroup" aria-label="How to split" className="flex flex-col gap-2 pb-2.5 pt-1.5 shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
                  <div className="pt-2 text-xs font-extrabold text-muted-foreground">HOW TO SPLIT</div>
                  {SPLIT_CHOICES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={d.mode === m.value}
                      onClick={() => setDish({ mode: m.value })}
                      className={cn("cv-press flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-300", d.mode === m.value ? "bg-background" : "bg-card")}
                    >
                      <span className="flex-1">
                        <span className="block text-[15px] font-extrabold">{m.label}</span>
                        <span className="block text-xs font-semibold text-muted-foreground">{m.caption}</span>
                      </span>
                      <Dot on={d.mode === m.value} size={22} />
                    </button>
                  ))}
                </div>
                {d.mode === "now" ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setPq("");
                      setSheet("people");
                    }}
                    className="cv-press flex h-16 w-full items-center gap-3 text-left shadow-[inset_0_1px_0_hsl(var(--cp-line))]"
                  >
                    <span className="flex-1">
                      <span className="block text-xs font-extrabold text-muted-foreground">WHO ATE HOW MUCH</span>
                      <span className={cn("cv-num block text-base font-extrabold", who.over ? "text-cp-owe" : "text-foreground")}>{who.text}</span>
                    </span>
                    <span className="flex">
                      {stack.map((e) => (
                        <span key={e.subjectId} aria-hidden="true" className="-ml-2 flex h-8 w-8 items-center justify-center rounded-full bg-cp-accent-tint text-xs font-extrabold text-cp-accent-text shadow-[0_0_0_2px_hsl(var(--card))]">
                          {e.label.charAt(0).toUpperCase()}
                        </span>
                      ))}
                    </span>
                    <Chevron />
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          {session.steps.length > 0 ? (
            <StepsCard title={stepsTitle(session)} steps={session.steps} open={stepsOpen} onOpen={() => setStepsOpen((o) => !o)} onToggle={(i) => save((s) => toggleStep(s, i))} />
          ) : null}

          <div className="flex justify-center">
            {discarding ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[20px] bg-card p-3">
                <span className="text-sm font-semibold">Discard this dish? Nothing is posted.</span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => setDiscarding(false)} className="cv-press h-10 rounded-[14px] bg-background px-3.5 text-[13px] font-extrabold">
                    Keep cooking
                  </button>
                  <button type="button" onClick={discard} className="cv-press h-10 rounded-[14px] bg-cp-expired-tint px-3.5 text-[13px] font-extrabold text-cp-expired">
                    Discard
                  </button>
                </span>
              </div>
            ) : (
              <button type="button" onClick={() => setDiscarding(true)} className="min-h-11 px-3 text-[13px] font-bold text-muted-foreground">
                Discard
              </button>
            )}
          </div>
    </>
  );
  const foot = (
    <>
      {/* the sticky Cook & post */}
      <div data-toast-above="" className="sticky bottom-0 z-30 bg-background px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
        {alert ? (
          <p role="alert" className="mb-2 rounded-2xl bg-cp-expired-tint p-3 text-sm font-semibold text-cp-expired">
            {alert}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void post()}
          aria-disabled={!canPost || busy}
          className={cn("cv-press cv-num h-[58px] w-full rounded-[20px] text-[17px] font-extrabold text-primary-foreground transition-colors duration-300", canPost ? "bg-primary" : "bg-cp-line text-muted-foreground")}
        >
          {busy ? "Posting…" : cookPostLabel(postTo, group?.name ?? null, totals.totalMinor, currency)}
        </button>
      </div>

      <CanvasPanel open={sheet === "group"} onClose={() => setSheet(null)} title="Share with" height="62%">
        <div role="radiogroup" aria-label="Share with" className="flex flex-col gap-1.5">
          {share.options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={postTo === o.key}
              disabled={o.disabledReason !== null}
              onClick={() => {
                save((s) => setPostTo(s, o.key));
                setSheet(null);
              }}
              className="cv-press flex items-center gap-3 rounded-[18px] bg-card px-3 py-2.5 text-left disabled:opacity-50"
            >
              <FoodIcon name={o.kind === "me" ? "pot" : groupIconFor(o.name)} size={26} tile={42} />
              <span className="flex-1">
                <span className="block text-[15px] font-extrabold">{o.name}</span>
                <span className="cv-num block text-xs font-semibold text-muted-foreground">{o.disabledReason ?? o.meta}</span>
              </span>
              <Dot on={postTo === o.key} size={24} />
            </button>
          ))}
        </div>
      </CanvasPanel>

      <CanvasPanel open={sheet === "people"} onClose={() => setSheet(null)} title="Who ate" height="86%">
        <div className="flex flex-col gap-2.5">
          <label className="flex h-12 items-center gap-2.5 rounded-2xl bg-card px-3.5">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="text-muted-foreground" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Search people" aria-label="Search people" className="flex-1 border-0 bg-transparent text-base outline-none" />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!roster} onClick={() => roster && setDish({ halves: everyone(roster, meId) })} className="cv-press h-10 flex-1 rounded-[14px] bg-card text-[13px] font-extrabold">
              Everyone
            </button>
            <button type="button" onClick={() => setDish({ halves: { [meId]: 2 } })} className="cv-press h-10 flex-1 rounded-[14px] bg-card text-[13px] font-extrabold">
              Only me
            </button>
          </div>
          {members.error ? (
            <div className="flex items-center justify-between gap-3 rounded-[20px] bg-card p-4">
              <p className="text-sm text-muted-foreground">Couldn&apos;t load who&apos;s in {group?.name ?? "the group"}.</p>
              <Button variant="ghost" className={K_BUTTON} onClick={members.reload}>
                Try again
              </Button>
            </div>
          ) : (
            <ul className="rounded-[20px] bg-card px-3 py-1" aria-busy={roster === null}>
              {shownEaters.map((e) => (
                <li key={e.subjectId} className="flex h-[58px] items-center gap-3">
                  <span aria-hidden="true" className={cn("flex h-[38px] w-[38px] items-center justify-center rounded-full bg-cp-accent-tint text-[15px] font-extrabold text-cp-accent-text", e.half === 0 && "opacity-50")}>
                    {e.label.charAt(0).toUpperCase()}
                  </span>
                  <span className={cn("flex-1 text-[15px] font-bold", e.half === 0 && "opacity-50")}>{e.label}</span>
                  <span className="flex h-[38px] items-center rounded-[13px] bg-background">
                    <button type="button" aria-label={`Less for ${e.label}`} disabled={!e.canLess} onClick={() => setDish({ halves: stepEater(d.halves, e.subjectId, -1) })} className="cv-press h-[38px] w-[34px] text-lg font-extrabold disabled:opacity-40">
                      −
                    </button>
                    <span className="cv-num min-w-7 text-center text-[15px] font-extrabold">{servingAmount(e.half, serving)}</span>
                    <button type="button" aria-label={`More for ${e.label}`} disabled={!e.canMore} onClick={() => setDish({ halves: stepEater(d.halves, e.subjectId, 1) })} className="cv-press h-[38px] w-[34px] text-lg font-extrabold disabled:opacity-40">
                      +
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setSheet(null)} className="cv-press cv-num h-[54px] rounded-[18px] bg-primary text-base font-extrabold text-primary-foreground">
            {whoAteDone(d)}
          </button>
        </div>
      </CanvasPanel>

      {/* Every pantry and Bought it just now (today's item picker): the board has no place for it, so it stays a sheet. */}
      <Sheet open={sheet === "add"} onOpenChange={(open) => setSheet(open ? "add" : null)}>
        <SheetContent side="bottom" aria-describedby={undefined} className={cn(PICKER_SHEET, CLOSE_44)}>
          <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-cp-line" />
          <SheetTitle className="flex min-h-11 shrink-0 items-center pr-12 text-xl font-extrabold">Add an ingredient</SheetTitle>
          <PantryPanel
            variant="sheet"
            idPrefix="session-pantry"
            dishLines={dishLines}
            currency={group?.currency ?? (dishLines.length > 0 ? currency : null)}
            dishCurrency={currency}
            full={session.lines.length >= MAX_DISH_INGREDIENTS}
            meId={meId}
            names={names}
            onAdd={(item) => save((s) => addItemLine(s, item))}
            onAddNew={(line) => save((s) => addBoughtLine(s, line))}
            newKey={() => `new:${session.seq}`}
          />
          <button type="button" onClick={() => setSheet(null)} className="cv-press mb-[env(safe-area-inset-bottom)] h-12 w-full shrink-0 rounded-[18px] bg-primary text-base font-extrabold text-primary-foreground">
            Done
          </button>
        </SheetContent>
      </Sheet>
    </>
  );

  if (wide) {
    // Desktop (cookpool-desktop DK-7, design.md §5): the head and ingredients | sharing and who ate, Cook & post at the right column's foot.
    return (
      <div data-cv="cook" data-desktop="" className="grid min-h-dvh grid-cols-2 items-start gap-6 bg-background px-6 py-6">
        <div className="flex flex-col gap-3.5">
          {head}
          {leftCol}
        </div>
        <div className="sticky top-6 flex flex-col gap-3.5">
          {rightCol}
          {foot}
        </div>
      </div>
    );
  }

  return (
    <div data-cv="cook" className="cv-rise -mx-4 -mt-3 flex min-h-dvh flex-col bg-background sm:-mx-6">
      <div className="flex-1 pb-28">
        {head}

        <div className="flex flex-col gap-3.5 px-5 pb-5 pt-4">
          {leftCol}
          {rightCol}
        </div>
      </div>

      {foot}
    </div>
  );
}

/** One line of IN THE DISH: its food tile, name, cost · where from, and − amount +; an ask (PN-9) under it. */
function CookLine({ view: v, flagged, onStep, onAsk, onCancelAsk }: { view: SessionLineView; flagged: boolean; onStep: (d: 1 | -1) => void; onAsk: () => void; onCancelAsk: () => void }) {
  const sub = v.missing ? v.sub : [v.costNote, v.sub].filter(Boolean).join(" · ");
  return (
    <li id={lineId(v.key)} className={cn("scroll-mt-24 rounded-[20px] bg-card py-2.5 pl-3 pr-2.5", flagged && "outline outline-2 -outline-offset-2 outline-cp-expired")}>
      <div className="flex items-center gap-3">
        <FoodIcon name={foodIconFor(v.name)} size={28} tile={44} className={cn(v.missing && "opacity-50")} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-extrabold">{v.name}</div>
          <div className="cv-num truncate text-xs font-bold text-muted-foreground">{sub}</div>
        </div>
        {v.canEdit ? (
          <div role="group" aria-label={`${v.name} amount`} className="flex h-10 items-center rounded-[14px] bg-background">
            <button type="button" aria-label={v.lessLabel} disabled={!v.canLess} onClick={() => onStep(-1)} className="cv-press h-10 w-9 text-lg font-extrabold disabled:opacity-40">
              −
            </button>
            <span className="cv-num min-w-[60px] text-center text-[13px] font-extrabold">{v.amount}</span>
            <button type="button" aria-label={v.moreLabel} disabled={!v.canMore} onClick={() => onStep(1)} className="cv-press h-10 w-9 text-lg font-extrabold disabled:opacity-40">
              +
            </button>
          </div>
        ) : (
          <span className="cv-num px-2 text-[13px] font-extrabold text-muted-foreground">{v.missing ? "—" : v.amount}</span>
        )}
      </div>
      {v.ask ? (
        <div className="mt-2 flex items-center justify-between gap-2 pl-14">
          {v.ask.text ? (
            <span role="status" className={cn("text-xs font-semibold", v.ask.state === "approved" ? "text-cp-accent-text" : v.ask.state === "waiting" ? "text-cp-soon" : "text-muted-foreground")}>
              {v.ask.text}
            </span>
          ) : (
            <span />
          )}
          {v.ask.cancel ? (
            <button type="button" onClick={onCancelAsk} className="cv-press h-8 shrink-0 rounded-xl bg-cp-soon-tint px-3 text-xs font-extrabold text-cp-soon">
              Cancel ask
            </button>
          ) : v.ask.button ? (
            <button type="button" onClick={onAsk} aria-label={v.ask.buttonLabel ?? v.ask.button} className="cv-press h-8 shrink-0 rounded-xl bg-cp-accent-tint px-3 text-xs font-extrabold text-primary">
              {v.ask.button}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Dot({ on, size }: { on: boolean; size: 22 | 24 }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className={cn("flex items-center justify-center rounded-full", on ? "shadow-[inset_0_0_0_2px_hsl(var(--primary))]" : "shadow-[inset_0_0_0_2px_hsl(var(--cp-line))]")}>
      <span className={cn("h-[11px] w-[11px] rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(.3,1.4,.5,1)]", on ? "scale-100" : "scale-0")} />
    </span>
  );
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="text-muted-foreground" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
  );
}

const lineId = (key: string) => `session-line-${key.replace(/[^A-Za-z0-9_-]/g, "-")}`;
const KITCHEN = "/pantry";
const NO_GROUPS: readonly MyGroupBalance[] = [];
const PICKER_SHEET = "mx-auto h-[88dvh] max-w-xl gap-0 overflow-hidden rounded-t-[30px] border-x-0 bg-background px-4 pb-3 pt-2.5 shadow-2xl focus:outline-none";
