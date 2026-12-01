"use client";

import * as React from "react";
import Link from "./link";
import { useSearchParams } from "next/navigation";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { COOKING_AI_ON } from "@/lib/features";
import { qk, useApiQuery } from "@/lib/query";
import { cannotInstallLine, ROW_TITLE } from "@/lib/install";
import { LOOKS, LOOK_KEY, applyLook, parseLook, type Look } from "@/lib/look";
import { Skeleton } from "@/components/ui/skeleton";
import { CV_LINE, CanvasGroupCard, CanvasLineBody, CanvasLineIcon, CanvasLineTile, CanvasMenuRow, CanvasMorph, CanvasPanel, CanvasSegmented, CanvasSplit, useDesk } from "../canvas/kit";
import { parseSplitOpen, withSplitOpen } from "../canvas/split";
import { useGroups, useProfile } from "./data";
import { usePasskeysHere } from "./passkey-ui";
import { SecurityBody } from "./passkey-security-ui";
import { IosInstallSheet, useInstall } from "./install-ui";
import { useBlocks, useMyCommunityProfile, usePersonProfile } from "./community-data";
import { BlockedList, FollowRequests } from "./community-ui";
import { HandleSetup } from "./community-setup-ui";
import { countText, profileHref } from "./community";
import { MeCard, useSignOut } from "./you-me-ui";
import { AiSettingsBody, aiUsedValue, useAiView } from "./ai-settings-ui";
import { AssistantsBody, useAssistantsValue } from "./assistants-ui";
import { useMyDishes } from "./cooks-data";
import { PROFILE_DISH_DAYS, cookCount, cooksAWeek, cooksAWeekText, recentCooks } from "./cooks";
import { useMyRecipes } from "./recipes-data";
import { profileRecipeRows } from "./cook-hub";
import { foodIconFor } from "./food-icons";
import { HELP_CENTRE, HELP_CENTRE_HREF, PRIVACY_AND_TERMS, PRIVACY_HREF, PUSH_TITLE, SIGN_OUT, shownName } from "./you";
import { SIGN_OUT_BODY, YOU_SHEET_HEIGHT, YOU_SHEET_TITLE, blockedValue, cookLine, signInValue, weekBars, youSheetFrom, type YouSheet } from "./you-canvas";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/** The board's row icons (`pf.account`, `pf.ai`). */
const ICON = {
  shield: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  install: "M12 3v12M7 10l5 5 5-5M5 21h14",
  look: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18",
  bell: "M6 16V11a6 6 0 1112 0v5l2 2H4zM10 20a2 2 0 004 0",
  ai: "M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z",
  chat: "M4 5h16v11H8l-4 4z",
  blocked: "M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9a2.5 2.5 0 114 2c-.8.5-1.5 1-1.5 2M12 17h.01",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
} as const;

/**
 * cookpool-canvas CV-13: You, the Main board's YOU. Centred: the 96px avatar
 * (its pencil opens Your public profile), the name (24, 800), the @handle,
 * About, and followers · following · Public profile ›. The cooking card
 * (dishes cooked · recipes · groups over eight weeks of bars) opens Your
 * cooking. Then ACCOUNT (Sign-in & passkeys, Install the app, Appearance),
 * NOTIFICATIONS ON THIS PHONE, AI & ASSISTANTS (AI, Assistants), PRIVACY
 * (Blocked people, Help, Privacy and terms) and Sign out, which asks first.
 * Every sheet is the kitchen sheet; `?sheet=` opens one (the old You pages
 * land here).
 * cookpool-desktop DK-9: from 1024px the profile and menu sit on the left and the chosen sheet's
 * content opens in the right pane (CanvasSplit), named in the address as `?open=sheet:<id>`;
 * Sign out stays the kit's dialog (a confirm, not content). Below 1024px nothing changes.
 */
export function CanvasYou() {
  const profile = useProfile();
  const user = profile.data;
  const mine = useMyCommunityProfile();
  const pub = mine.data?.profile ?? null;
  const read = usePersonProfile(pub?.handle ?? null);
  const counts = read.data?.counts ?? null;
  const params = useSearchParams();
  const desk = useDesk();
  const [sheet, setSheet] = React.useState<YouSheet | null>(() => youSheetFrom(params?.get("sheet")) ?? youSheetFrom(parseSplitOpen(params?.get("open"), ["sheet"])?.id));
  const close = React.useCallback(() => setSheet(null), []);
  // DK-9: at desktop every sheet but Sign out is the pane's content.
  const inPane = desk && sheet !== null && sheet !== "signout";
  const paneOpen = inPane ? `sheet:${sheet}` : null;

  // A sheet named in the address opens once; the address then drops it, so Back or a reload does not open it again.
  // At desktop the pane's `?open=` stays, so a refresh lands on the same sheet.
  React.useEffect(() => {
    if (params?.get("sheet")) window.history.replaceState(window.history.state, "", withSplitOpen("/you", desk ? paneOpen : null));
  }, [params]);

  const name = user ? shownName(user) : "You";

  return (
    <CanvasSplit open={paneOpen} label="Settings" empty="Pick a setting">
    <main data-cv="screen" data-you="canvas" className="mx-auto flex w-full max-w-[480px] flex-col gap-3 pb-[100px] pt-2.5 text-foreground min-[1024px]:px-5 min-[1024px]:pb-8">
      <div className="cv-rise">
        <header className="flex flex-col items-center pt-1 text-center">
          <button type="button" onClick={() => setSheet("edit")} aria-label="Edit profile" className="cv-press relative flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--cp-accent-tint))] text-[26px] font-extrabold text-primary">
            {user ? name.charAt(0).toUpperCase() : <Skeleton className="h-16 w-16 rounded-full" />}
            <span aria-hidden className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background shadow-[0_0_0_2px_hsl(var(--background))]">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
            </span>
          </button>
          {profile.loading ? <Skeleton className="mt-2 h-6 w-36" /> : <h1 className="mt-2 max-w-full truncate text-[20px] font-extrabold">{name}</h1>}
          {pub ? (
            <span className="max-w-full truncate text-[14px] font-bold text-muted-foreground">@{pub.handle}</span>
          ) : user ? (
            <span className="max-w-full truncate text-[14px] font-bold text-muted-foreground">{user.email}</span>
          ) : null}
          {pub?.about ? <p className="mt-1.5 max-w-[280px] text-[14px] font-semibold">{pub.about}</p> : null}
          {profile.error && !user ? (
            <button type="button" onClick={profile.reload} className="cv-press mt-2 text-[13px] font-extrabold text-primary">Couldn&apos;t load your name · Try again</button>
          ) : null}
          <div className="cv-num mt-3 flex flex-wrap justify-center gap-[18px] text-[13px] font-bold text-muted-foreground">
            {pub ? (
              <>
                <Link href={profileHref(pub.handle, "followers")} className="cv-press"><b className="text-foreground">{counts ? countText(counts.followers) : "–"}</b> followers</Link>
                <Link href={profileHref(pub.handle, "following")} className="cv-press"><b className="text-foreground">{counts ? countText(counts.following) : "–"}</b> following</Link>
                <Link href={profileHref(pub.handle)} className="cv-press text-primary">Public profile ›</Link>
              </>
            ) : mine.loading ? null : (
              <button type="button" onClick={() => setSheet("edit")} className="cv-press text-primary">Pick a handle so cooks can follow you ›</button>
            )}
          </div>
        </header>
      </div>

      {user ? <CookingCard meId={user.id} onOpen={() => setSheet("cooking")} /> : null}

      <CanvasGroupCard title="Account">
        <SignInRow onOpen={() => setSheet("security")} />
        <InstallRow />
        <AppearanceRow onOpen={() => setSheet("appearance")} />
      </CanvasGroupCard>

      <CanvasGroupCard title="Notifications on this phone">
        <CanvasMenuRow icon={<CanvasLineIcon d={ICON.bell} />} label={PUSH_TITLE} value="On this phone" href="/you/notifications" />
      </CanvasGroupCard>

      <CanvasGroupCard title="AI & assistants">
        {COOKING_AI_ON ? <AiRow onOpen={() => setSheet("ai")} /> : null}
        <AssistantsRow onOpen={() => setSheet("assistants")} />
      </CanvasGroupCard>

      <CanvasGroupCard title="Privacy">
        <BlockedRow onOpen={() => setSheet("blocked")} />
        <CanvasMenuRow icon={<CanvasLineIcon d={ICON.help} />} label={HELP_CENTRE} href={HELP_CENTRE_HREF} />
        <CanvasMenuRow icon={<CanvasLineIcon d={ICON.doc} />} label={PRIVACY_AND_TERMS} href={PRIVACY_HREF} />
      </CanvasGroupCard>

      <div className="cv-rise">
        <button type="button" onClick={() => setSheet("signout")} className="cv-press h-[54px] w-full rounded-[18px] bg-card text-[15px] font-extrabold text-[hsl(var(--cp-owe))]">
          {SIGN_OUT}
        </button>
      </div>

      {desk ? (
        <>
          {/* DK-9: the sheet's content in the pane; Back and Escape close it. */}
          <CanvasMorph open={inPane} from={null} label={sheet ? YOU_SHEET_TITLE[sheet] : ""} onClose={close}>
            {sheet && inPane ? (
              <div data-you-pane={sheet} className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-8 pb-8 pt-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-extrabold">{YOU_SHEET_TITLE[sheet]}</h2>
                  <button type="button" aria-label="Close" onClick={close} className="cv-press flex h-10 w-10 items-center justify-center rounded-full bg-background">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                <YouSheetBody sheet={sheet} meId={user?.id ?? null} close={close} />
              </div>
            ) : null}
          </CanvasMorph>
          <CanvasPanel open={sheet === "signout"} onClose={close} title={YOU_SHEET_TITLE.signout} height={YOU_SHEET_HEIGHT.signout}>
            <SignOutSheet onCancel={close} />
          </CanvasPanel>
        </>
      ) : (
      <CanvasPanel open={sheet !== null} onClose={close} title={sheet ? YOU_SHEET_TITLE[sheet] : ""} height={sheet ? YOU_SHEET_HEIGHT[sheet] : "62%"}>
        {sheet ? <YouSheetBody sheet={sheet} meId={user?.id ?? null} close={close} /> : null}
      </CanvasPanel>
      )}
    </main>
    </CanvasSplit>
  );
}

/** One You sheet's content: the phone's sheet body, or (DK-9) the desktop pane's. */
function YouSheetBody({ sheet, meId, close }: { sheet: YouSheet; meId: string | null; close: () => void }) {
  return (
    <>
        {sheet === "edit" ? (
          <EditSheet onSaved={close} />
        ) : sheet === "cooking" && meId ? (
          <CookingSheet meId={meId} />
        ) : sheet === "security" ? (
          <div className="flex flex-col gap-4"><SecurityBody /></div>
        ) : sheet === "appearance" ? (
          <AppearanceSheet />
        ) : sheet === "ai" && COOKING_AI_ON ? (
          <AiSettingsBody />
        ) : sheet === "assistants" ? (
          <AssistantsBody />
        ) : sheet === "blocked" ? (
          <BlockedList />
        ) : sheet === "signout" ? (
          <SignOutSheet onCancel={close} />
        ) : null}
    </>
  );
}

/** The cooking card: dishes cooked · recipes · groups, then eight weeks of bars, this week in the accent. */
function CookingCard({ meId, onOpen }: { meId: string; onOpen: () => void }) {
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const recipes = useMyRecipes();
  const groups = useGroups();
  const [now] = React.useState(() => new Date());
  const weeks = cooksAWeek(dishes.dishes, meId, now);
  const cooked = cookCount(dishes.dishes, meId);
  const stat = (n: React.ReactNode, word: string, mid = false) => (
    <div className={mid ? "shadow-[inset_1px_0_0_hsl(var(--cp-line)),inset_-1px_0_0_hsl(var(--cp-line))]" : undefined}>
      <div className="cv-num text-[22px] font-extrabold">{n}</div>
      <div className="text-[12px] font-bold text-muted-foreground">{word}</div>
    </div>
  );
  return (
    <div className="cv-rise">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Your cooking: ${cooked} dishes, ${recipes.data?.length ?? 0} recipes, ${groups.data?.length ?? 0} groups, ${cooksAWeekText(weeks)}`}
        className="cv-press flex w-full flex-col gap-3.5 rounded-[24px] bg-card p-4 text-left"
      >
        <div className="grid grid-cols-3 text-center">
          {stat(cooked, "dishes cooked")}
          {stat(recipes.data?.length ?? "–", "recipes", true)}
          {stat(groups.data?.length ?? "–", "groups")}
        </div>
        <div>
          <div aria-hidden className="flex h-12 items-end gap-1.5">
            {weekBars(weeks).map((w, i) => (
              <span key={i} className={cx("flex-1 rounded-md", w.now ? "bg-primary" : "bg-[hsl(var(--cp-accent-tint))]")} style={{ height: `${w.pct}%` }} />
            ))}
          </div>
          <div className="cv-num mt-1.5 flex justify-between text-[12px] font-bold text-muted-foreground">
            <span>Cooks a week · last 8</span>
            <span className="text-foreground">{weeks[weeks.length - 1] ?? 0} this week ›</span>
          </div>
        </div>
      </button>
    </div>
  );
}

/** Your cooking: Recipes | Cooks, each a rows card; your groups under it (the card's third number). */
function CookingSheet({ meId }: { meId: string }) {
  const [list, setList] = React.useState<"recipes" | "cooks">("recipes");
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const recipes = useMyRecipes();
  const groups = useGroups();
  const [now] = React.useState(() => new Date());
  const groupNames = React.useMemo(() => new Map((groups.data ?? []).map((g) => [g.id, g.name] as const)), [groups.data]);
  const cooks = React.useMemo(() => recentCooks(dishes.dishes, meId, { groupNames, now }), [dishes.dishes, meId, groupNames, now]);
  const recipeRows = React.useMemo(() => (recipes.data ? profileRecipeRows(recipes.data) : []), [recipes.data]);
  const rows =
    list === "recipes"
      ? recipeRows.map((r) => ({ id: r.id, href: r.href, title: r.name, sub: r.meta }))
      : cooks.map((c) => ({ id: c.dishId, href: c.href, title: c.name, sub: cookLine(c) }));
  const loading = list === "recipes" ? recipes.loading : dishes.loading;
  return (
    <div className="flex flex-col gap-3">
      <CanvasSegmented label="Your cooking" options={[{ value: "recipes", label: "Recipes" }, { value: "cooks", label: "Cooks" }] as const} value={list} onChange={setList} />
      <div className="rounded-[20px] bg-card px-3 py-1">
        {loading ? (
          <Skeleton className="my-2 h-11 w-full rounded-xl" />
        ) : rows.length === 0 ? (
          <div className="p-[18px] text-center text-[13px] font-semibold text-muted-foreground">{list === "recipes" ? "No recipes yet" : "Nothing cooked yet"}</div>
        ) : (
          <ul className="[&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={r.href} className={cx(CV_LINE, "cv-press min-h-[60px]")}>
                  <CanvasLineBody leading={<CanvasLineTile icon={foodIconFor(r.title)} />} title={r.title} sub={r.sub} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {groups.data && groups.data.length > 0 ? (
        <Link href="/groups" className="cv-press flex min-h-11 items-center justify-center text-[14px] font-extrabold text-primary">
          Your groups · {groups.data.length} ›
        </Link>
      ) : null}
    </div>
  );
}

/** Your public profile: HandleSetup (name, handle, about, who can follow you, Save), follow requests while private, and the name your groups see. */
function EditSheet({ onSaved }: { onSaved: () => void }) {
  const profile = useProfile();
  const mine = useMyCommunityProfile();
  return (
    <div className="flex flex-col gap-4">
      <HandleSetup bare onSaved={onSaved} />
      {mine.data?.profile?.privacy === "private" ? <FollowRequests /> : null}
      {profile.data ? (
        <section aria-label="The name your groups see" className="flex flex-col gap-2">
          <h3 className="mx-1 text-[12px] font-extrabold uppercase text-muted-foreground">The name your groups see</h3>
          <MeCard user={profile.data} />
        </section>
      ) : null}
    </div>
  );
}

function SignInRow({ onOpen }: { onOpen: () => void }) {
  const { client } = useSession();
  const { runs } = usePasskeysHere();
  const keys = useApiQuery(qk.passkeys(), () => wrap(() => client.auth.passkeys()), { enabled: runs === true });
  return <CanvasMenuRow icon={<CanvasLineIcon d={ICON.shield} />} label="Sign-in & passkeys" value={signInValue(runs, keys.data ? keys.data.passkeys.length : null)} onClick={onOpen} />;
}

/** Install the app (PW-2's flow: the prompt, or the iPhone steps); "Installed" in the app, a browser that can't says why. */
function InstallRow() {
  const { way, userAgent, prompt } = useInstall();
  const [open, setOpen] = React.useState(false);
  const line = way && way !== "installed" ? cannotInstallLine(way) : null;
  const value = way === null ? null : way === "installed" ? "Installed" : line ?? "Home screen";
  const act = () => {
    if (way === "ios") setOpen(true);
    else if (way && way !== "installed" && !line) void prompt();
  };
  return (
    <>
      <CanvasMenuRow icon={<CanvasLineIcon d={ICON.install} />} label={ROW_TITLE} value={value} onClick={act} />
      {way === "ios" ? <IosInstallSheet open={open} onOpenChange={setOpen} userAgent={userAgent} /> : null}
    </>
  );
}

/** Appearance (KC-9): System · Light · Dark, on this device. */
function useLook(): [Look, (l: Look) => void] {
  const [look, setLook] = React.useState<Look>("system");
  React.useEffect(() => {
    try {
      setLook(parseLook(window.localStorage.getItem(LOOK_KEY)));
    } catch {
      // Storage blocked: System.
    }
  }, []);
  const choose = (next: Look) => {
    setLook(next);
    applyLook(next, document.documentElement);
    try {
      if (next === "system") window.localStorage.removeItem(LOOK_KEY);
      else window.localStorage.setItem(LOOK_KEY, next);
    } catch {
      // Storage blocked: the look holds until the page is closed.
    }
  };
  return [look, choose];
}

function AppearanceRow({ onOpen }: { onOpen: () => void }) {
  const [look] = useLook();
  return <CanvasMenuRow icon={<CanvasLineIcon d={ICON.look} />} label="Appearance" value={LOOKS.find((l) => l.id === look)?.label ?? null} onClick={onOpen} />;
}

function AppearanceSheet() {
  const [look, choose] = useLook();
  return <CanvasSegmented label="Appearance" options={LOOKS.map((l) => ({ value: l.id, label: l.label }))} value={look} onChange={choose} />;
}

function AiRow({ onOpen }: { onOpen: () => void }) {
  const { view } = useAiView();
  return <CanvasMenuRow accent icon={<CanvasLineIcon d={ICON.ai} />} label="AI" value={aiUsedValue(view)} onClick={onOpen} />;
}

function AssistantsRow({ onOpen }: { onOpen: () => void }) {
  return <CanvasMenuRow accent icon={<CanvasLineIcon d={ICON.chat} />} label="Assistants" value={useAssistantsValue()} onClick={onOpen} />;
}

function BlockedRow({ onOpen }: { onOpen: () => void }) {
  const blocks = useBlocks();
  return <CanvasMenuRow icon={<CanvasLineIcon d={ICON.blocked} />} label="Blocked people" value={blockedValue(blocks.data ? blocks.data.blocks.length : null)} onClick={onOpen} />;
}

/** The board's confirm: its line, Cancel and the red Sign out (this device's push first, then the session). */
function SignOutSheet({ onCancel }: { onCancel: () => void }) {
  const { busy, signOut } = useSignOut();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] font-semibold leading-normal text-muted-foreground">{SIGN_OUT_BODY}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="cv-press h-[52px] rounded-[18px] bg-card text-[15px] font-extrabold">Cancel</button>
        <button type="button" onClick={signOut} disabled={busy} aria-busy={busy || undefined} className="cv-press h-[52px] rounded-[18px] bg-[hsl(var(--cp-owe))] text-[15px] font-extrabold text-primary-foreground disabled:opacity-60">
          {SIGN_OUT}
        </button>
      </div>
    </div>
  );
}
