"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  IdCard,
  LogOut,
  Pencil,
  Sparkles,
  SunMoon,
  UserRound,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { PROFILE_ABOUT_MAX, PROFILE_NAME_MAX, normalizeHandle } from "@saas/contracts/kitchen";
import { COOKING_AI_ON } from "@/lib/features";
import { splitecoAppUrl } from "@/lib/app-config";
import { cannotInstallLine } from "@/lib/install";
import { LOOK_KEY, applyLook, parseLook, type Look } from "@/lib/look";
import { setAiSwitch } from "@/lib/ai-switches";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/cn";
import { applyNewName, useGroups, useProfile } from "@/components/kitchen/data";
import { useAnswerRequest, useBlock, useBlocks, useFollowRequests, useHandleAvailability, useMyCommunityProfile, usePersonProfile, useSaveMyProfile } from "@/components/kitchen/community-data";
import {
  HANDLE_CHECK_MS,
  PRIVACY_MODES,
  canSaveProfile,
  countText,
  draftChanged,
  handleNote,
  profileDraft,
  profileHref,
  saveProfileRequest,
  saveRefusalText,
  shouldCheckHandle,
  type ProfileDraft,
} from "@/components/kitchen/community";
import { blockedRow, peopleRows } from "@/components/kitchen/community-people";
import { useSettled } from "@/components/kitchen/recipe-ui";
import { IosInstallSheet, useInstall } from "@/components/kitchen/install-ui";
import { useSignOut } from "@/components/kitchen/you-me-ui";
import { nameToSave, shownName } from "@/components/kitchen/you";
import { cleanDisplayName, namePrefill, saveNameOutcome, NAME_MAX } from "@/components/kitchen/sign-in";
import { aiUsedValue, useAiView } from "@/components/kitchen/ai-settings-ui";
import { AI_SETTINGS_LEAD } from "@/components/kitchen/ai-settings";
import { AssistantsBody, useAssistantsValue } from "@/components/kitchen/assistants-ui";
import { NotificationsScreen } from "@/components/kitchen/notify-ui";
import { PersonProfileScreen } from "@/components/kitchen/community-profile-ui";
import { useMyDishes } from "@/components/kitchen/cooks-data";
import { PROFILE_DISH_DAYS, cookCount, cooksAWeek, recentCooks } from "@/components/kitchen/cooks";
import { useMyRecipes } from "@/components/kitchen/recipes-data";
import { profileRecipeRows } from "@/components/kitchen/cook-hub";
import { cookLine, weekBars } from "@/components/kitchen/you-canvas";
import { useBack } from "@/components/kitchen/back-ui";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { KS_SURFACE, KsAvatar, KsButton, KsGlassCard, KsScreen, KsSegmented, KsStickyHeader, KsTabScreen } from "./ui";
import { ksToast } from "./toast";
import { appearanceSubtitle, appearanceToast, shownLook } from "./settings";
import { KS_YOU_PAGES, ksProfileSections, ksProfileStats, ksProfileSubline, type KsProfileRowId } from "./profile";

const ROW_ICONS: Record<KsProfileRowId, React.ComponentType<{ className?: string }>> = {
  edit: UserRound,
  name: IdCard,
  cooks: UtensilsCrossed,
  groups: Users,
  community: Users,
  explore: Compass,
  notifications: Bell,
  install: Download,
  appearance: SunMoon,
  ai: Sparkles,
  assistants: Bot,
  blocked: Ban,
  help: HelpCircle,
  privacy: FileText,
  spliteco: ExternalLink,
  signout: LogOut,
};

const H2 = "px-1 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400";
const FIELD =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 ks-dark:border-white/10 ks-dark:bg-white/5 ks-dark:text-white";
const LABEL = "text-xs font-bold text-slate-700 ks-dark:text-slate-300";
const MUTED = "text-xs text-slate-500 ks-dark:text-slate-400";

// ── Shells ────────────────────────────────────────────────────────

/** The round back control of a KS screen. */
export function KsBackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={onClick}
      className={cn("pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full", KS_SURFACE)}
    >
      <ChevronLeft className="h-5 w-5 text-slate-700 ks-dark:text-slate-200" aria-hidden />
    </button>
  );
}

/** A Profile sub-page (KS-15): the KS screen with Back and a title, the content below. */
export function KsYouScreen({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const back = useBack();
  return (
    <KsScreen className="font-ks">
      <div className="flex items-center gap-3 px-5 pb-3 pt-4">
        <KsBackButton onClick={back} />
        <div className="min-w-0">
          <h1 className="truncate font-ks-display text-[22px] font-bold leading-tight text-slate-900 ks-dark:text-white">{title}</h1>
          {subtitle ? <p className={MUTED}>{subtitle}</p> : null}
        </div>
      </div>
      <div className="space-y-4 px-5 pb-10">{children}</div>
    </KsScreen>
  );
}

function Panel({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div aria-label={label} className={cn("overflow-hidden rounded-2xl", KS_SURFACE, className)}>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <Panel className="p-5 text-center text-xs font-semibold text-slate-500 ks-dark:text-slate-400">{children}</Panel>;
}

function Loading() {
  return <div aria-hidden className={cn("h-16 animate-pulse rounded-2xl", KS_SURFACE)} />;
}

function KsSwitch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-emerald-500" : "bg-slate-300 ks-dark:bg-white/20")}
    >
      <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left]", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

// ── Appearance ────────────────────────────────────────────────────

function useKsLook(): ["light" | "dark", (next: "light" | "dark") => void] {
  const [look, setLook] = React.useState<Look>("system");
  const [phoneDark, setPhoneDark] = React.useState(false);
  React.useEffect(() => {
    try {
      setLook(parseLook(window.localStorage.getItem(LOOK_KEY)));
    } catch {
      // Storage blocked: System.
    }
    setPhoneDark(!!window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
  }, []);
  const choose = (next: "light" | "dark") => {
    setLook(next);
    applyLook(next, document.documentElement);
    try {
      window.localStorage.setItem(LOOK_KEY, next);
    } catch {
      // Storage blocked: the look holds until the page is closed.
    }
    ksToast(appearanceToast(next));
  };
  return [shownLook(look, phoneDark), choose];
}

// ── /you ──────────────────────────────────────────────────────────

/**
 * Profile (cookpool-shared-kitchen KS-15): `/you`, from the avatar's Settings & Profile sheet. A fixed
 * screen like the tabs (KsTabScreen): the header stays, the rest scrolls. The person (avatar with
 * the edit pencil, name, @handle, About, followers · following · public profile), the cooking stats
 * with eight weeks of bars, then every setting the old You had.
 */
export function KsProfilePage() {
  const router = useKitchenRouter();
  const profile = useProfile();
  const user = profile.data;
  const mine = useMyCommunityProfile();
  const pub = mine.data?.profile ?? null;
  const read = usePersonProfile(pub?.handle ?? null);
  const counts = read.data?.counts ?? null;
  const name = user ? shownName(user) : "";
  const [look, chooseLook] = useKsLook();
  const install = useInstall();
  const [iosOpen, setIosOpen] = React.useState(false);
  const [confirmOut, setConfirmOut] = React.useState(false);
  const blocks = useBlocks();
  const assistants = useAssistantsValue();
  const installLine = install.way && install.way !== "installed" ? cannotInstallLine(install.way) : null;

  const back = () => {
    if (window.history.length > 1) router.back();
    else router.replace("/cook");
  };

  const value: Partial<Record<KsProfileRowId, string | null>> = {
    install: install.way === null ? null : install.way === "installed" ? "Installed" : installLine ? "Not here" : "Home screen",
    appearance: look === "dark" ? "Dark" : "Light",
    assistants,
    blocked: blocks.data ? (blocks.data.blocks.length ? String(blocks.data.blocks.length) : "None") : null,
    edit: pub ? `@${pub.handle}` : mine.loading ? null : "Pick a handle",
  };

  const act = (id: KsProfileRowId, href: string | null) => {
    if (href) return router.push(href);
    if (id === "install") {
      if (install.way === "ios") setIosOpen(true);
      else if (install.way === "installed") ksToast("Cookpool is installed");
      else if (installLine) ksToast(installLine);
      else void install.prompt();
    } else if (id === "appearance") chooseLook(look === "dark" ? "light" : "dark");
    else if (id === "spliteco") {
      const url = splitecoAppUrl();
      if (url) window.open(url, "_blank", "noopener");
      else router.push("/spliteco");
    }
  };

  return (
    <KsTabScreen className="font-ks">
      <KsStickyHeader className="bg-[#F6F7F9] px-5 pb-3 pt-4 ks-dark:bg-[#0B0F14]">
        <div className="flex items-center gap-3">
          <KsBackButton onClick={back} />
          <h1 className="flex-1 font-ks-display text-[26px] font-bold leading-tight text-slate-900 ks-dark:text-white">Profile</h1>
          <button
            type="button"
            onClick={() => router.push(KS_YOU_PAGES.edit)}
            className={cn("pressable flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-slate-800 ks-dark:text-white", KS_SURFACE)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
          </button>
        </div>
      </KsStickyHeader>

      <div data-ks="profile" className="space-y-4 px-5 pb-8">
        <KsGlassCard className="flex flex-col items-center p-5 text-center">
          <button type="button" aria-label="Edit profile" onClick={() => router.push(KS_YOU_PAGES.edit)} className="relative">
            <KsAvatar name={name || null} index={0} className="h-20 w-20 text-2xl" />
            <span aria-hidden className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#0F172A] text-white ring-2 ring-white ks-dark:bg-emerald-500 ks-dark:text-slate-950 ks-dark:ring-[#121821]">
              <Pencil className="h-3.5 w-3.5" />
            </span>
          </button>
          {profile.loading ? (
            <span className="mt-3 h-6 w-36 animate-pulse rounded-md bg-slate-200 ks-dark:bg-white/10" />
          ) : (
            <h2 className="mt-3 max-w-full truncate font-ks-display text-xl font-bold text-slate-900 ks-dark:text-white">{name || "You"}</h2>
          )}
          <p className="max-w-full truncate text-sm text-slate-500 ks-dark:text-slate-400">{ksProfileSubline(pub?.handle, user?.email)}</p>
          {pub?.about ? <p className="mt-1.5 max-w-[280px] text-sm text-slate-700 ks-dark:text-slate-300">{pub.about}</p> : null}
          {profile.error && !user ? (
            <button type="button" onClick={profile.reload} className="mt-2 text-xs font-bold text-emerald-600">
              Couldn&apos;t load your name · Try again
            </button>
          ) : null}
          <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs text-slate-500 ks-dark:text-slate-400">
            {pub ? (
              <>
                <button type="button" onClick={() => router.push(profileHref(pub.handle, "followers"))}>
                  <b className="text-slate-900 ks-dark:text-white">{counts ? countText(counts.followers) : "–"}</b> followers
                </button>
                <button type="button" onClick={() => router.push(profileHref(pub.handle, "following"))}>
                  <b className="text-slate-900 ks-dark:text-white">{counts ? countText(counts.following) : "–"}</b> following
                </button>
                <button type="button" onClick={() => router.push(profileHref(pub.handle))} className="font-bold text-emerald-600 ks-dark:text-emerald-400">
                  Public profile ›
                </button>
              </>
            ) : mine.loading ? null : (
              <button type="button" onClick={() => router.push(KS_YOU_PAGES.edit)} className="font-bold text-emerald-600 ks-dark:text-emerald-400">
                Pick a handle so cooks can follow you ›
              </button>
            )}
          </div>
        </KsGlassCard>

        {user ? <CookingStats meId={user.id} onOpen={() => router.push(KS_YOU_PAGES.cooks)} /> : null}

        <KsGlassCard className="flex items-center justify-between p-4">
          <div>
            <p className="text-sm font-bold text-slate-900 ks-dark:text-white">Appearance</p>
            <p className={MUTED}>{appearanceSubtitle(look)}</p>
          </div>
          <KsSegmented
            label="Appearance"
            className="w-36 bg-white ks-dark:bg-black/30"
            value={look}
            onChange={(v) => v !== look && chooseLook(v)}
            options={[
              { id: "light", label: "Light", activeClassName: "bg-[#0F172A] text-white" },
              { id: "dark", label: "Dark", activeClassName: "bg-emerald-500 text-slate-950" },
            ]}
          />
        </KsGlassCard>

        {ksProfileSections({ aiOn: COOKING_AI_ON }).map((section) => (
          <section key={section.title} aria-label={section.title}>
            <h3 className={H2}>{section.title}</h3>
            <Panel>
              {section.rows
                .filter((r) => r.id !== "appearance")
                .map((row, i) => (
                  <MenuRow
                    key={row.id}
                    id={row.id}
                    label={row.label}
                    value={row.id === "ai" ? <AiValue /> : value[row.id] ?? null}
                    first={i === 0}
                    external={row.id === "spliteco" || row.id === "help" || row.id === "privacy"}
                    onClick={() => act(row.id, row.href)}
                  />
                ))}
            </Panel>
          </section>
        ))}

        {confirmOut ? (
          <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 ks-dark:border-rose-500/30 ks-dark:bg-rose-500/10">
            <p className="text-sm font-semibold text-slate-900 ks-dark:text-white">Sign out? You can sign back in with SplitEco.</p>
            <SignOutButtons onCancel={() => setConfirmOut(false)} />
          </div>
        ) : (
          <KsButton variant="danger" className="w-full py-3 text-sm" onClick={() => setConfirmOut(true)}>
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </KsButton>
        )}
      </div>
      {install.way === "ios" ? <IosInstallSheet open={iosOpen} onOpenChange={setIosOpen} userAgent={install.userAgent} /> : null}
    </KsTabScreen>
  );
}

function SignOutButtons({ onCancel }: { onCancel: () => void }) {
  const { busy, signOut } = useSignOut();
  return (
    <div className="grid grid-cols-2 gap-2">
      <KsButton variant="secondary" onClick={onCancel}>Cancel</KsButton>
      <KsButton variant="danger" onClick={signOut} disabled={busy} aria-busy={busy || undefined}>Sign out</KsButton>
    </div>
  );
}

function AiValue() {
  const { view } = useAiView();
  return <>{aiUsedValue(view)}</>;
}

function MenuRow({
  id,
  label,
  value,
  first,
  external,
  onClick,
}: {
  id: KsProfileRowId;
  label: string;
  value: React.ReactNode;
  first: boolean;
  external: boolean;
  onClick: () => void;
}) {
  const Icon = ROW_ICONS[id];
  return (
    <button
      type="button"
      data-ks-profile-row={id}
      onClick={onClick}
      className={cn("pressable flex w-full items-center gap-3 px-4 py-3 text-left", !first && "border-t border-slate-100 ks-dark:border-white/5")}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900 ks-dark:text-white">{label}</span>
      {value ? <span className="max-w-[45%] truncate text-xs text-slate-500 ks-dark:text-slate-400">{value}</span> : null}
      {external ? <ExternalLink className="h-4 w-4 text-slate-400" aria-hidden /> : <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />}
    </button>
  );
}

/** Dishes cooked · recipes · groups, then eight weeks of bars, this week in emerald. */
function CookingStats({ meId, onOpen }: { meId: string; onOpen: () => void }) {
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const recipes = useMyRecipes();
  const groups = useGroups();
  const [now] = React.useState(() => new Date());
  const weeks = cooksAWeek(dishes.dishes, meId, now);
  const stats = ksProfileStats({
    cooked: dishes.loading ? null : cookCount(dishes.dishes, meId),
    recipes: recipes.data ? recipes.data.length : null,
    groups: groups.data ? groups.data.length : null,
  });
  return (
    <button type="button" onClick={onOpen} aria-label="Your cooking" className={cn("pressable block w-full rounded-2xl p-4 text-left", KS_SURFACE)}>
      <div className="grid grid-cols-3 text-center">
        {stats.map((s, i) => (
          <div key={s.label} className={i === 1 ? "border-x border-slate-100 ks-dark:border-white/10" : undefined}>
            <div className="font-ks-display text-xl font-bold text-slate-900 ks-dark:text-white">{s.value}</div>
            <div className="text-[11px] font-semibold text-slate-500 ks-dark:text-slate-400">{s.label}</div>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-3 flex h-12 items-end gap-1.5">
        {weekBars(weeks).map((w, i) => (
          <span key={i} className={cn("flex-1 rounded-md", w.now ? "bg-emerald-500" : "bg-emerald-100 ks-dark:bg-emerald-500/20")} style={{ height: `${w.pct}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-bold text-slate-500 ks-dark:text-slate-400">
        <span>Cooks a week · last 8</span>
        <span className="text-slate-900 ks-dark:text-white">{weeks[weeks.length - 1] ?? 0} this week ›</span>
      </div>
    </button>
  );
}

// ── /you/profile: public profile ──────────────────────────────────

/** Your public profile: name, @handle (checked as you type), About, who can follow you; follow requests while private. */
export function KsEditProfileScreen() {
  const mine = useMyCommunityProfile();
  const user = useProfile();
  return (
    <KsYouScreen title="Public profile" subtitle="How cooks find and follow you">
      {mine.loading || user.loading ? (
        <Loading />
      ) : mine.error && !mine.data ? (
        <Empty>
          Couldn&apos;t load your profile.{" "}
          <button type="button" onClick={mine.reload} className="font-bold text-emerald-600">
            Try again
          </button>
        </Empty>
      ) : (
        <ProfileForm key={mine.data?.profile ? "mine" : "new"} groupName={user.data?.displayName ?? null} />
      )}
      {mine.data?.profile?.privacy === "private" ? <KsFollowRequests /> : null}
    </KsYouScreen>
  );
}

function ProfileForm({ groupName }: { groupName: string | null }) {
  const router = useKitchenRouter();
  const mine = useMyCommunityProfile();
  const profile = mine.data?.profile ?? null;
  const save = useSaveMyProfile();
  const [draft, setDraft] = React.useState<ProfileDraft>(() => profileDraft(profile, groupName));
  const [saving, setSaving] = React.useState(false);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const [now] = React.useState(() => new Date());
  const current = profile?.handle ?? null;
  const settled = useSettled(normalizeHandle(draft.handle), HANDLE_CHECK_MS);
  const availability = useHandleAvailability(settled, shouldCheckHandle(settled, current));
  const note = refusal ? { text: refusal, tone: "bad" as const } : handleNote({ typed: draft.handle, current, nextChangeAt: profile?.nextHandleChangeAt ?? null, availability: availability.data, now });
  const ready = canSaveProfile(draft, note) && draftChanged(draft, profile) && !saving;

  const edit = (patch: Partial<ProfileDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setRefusal(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    const r = await save(saveProfileRequest(draft));
    setSaving(false);
    if (!r.ok) return setRefusal(saveRefusalText(r.error, draft.handle, new Date()));
    ksToast(profile ? "Profile saved" : "You're on Community");
    router.push("/you");
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Panel className="space-y-4 p-4">
        <label className="block space-y-1.5">
          <span className={LABEL}>Name</span>
          <input value={draft.name} maxLength={PROFILE_NAME_MAX} autoComplete="name" onChange={(e) => edit({ name: e.target.value })} className={FIELD} />
        </label>
        <div className="space-y-1.5">
          <label htmlFor="ks-handle" className={LABEL}>Handle</label>
          <span className={cn(FIELD, "flex items-center gap-0.5", note.tone === "ok" && "border-emerald-500", note.tone === "bad" && "border-rose-500")}>
            <span aria-hidden className="text-slate-400">@</span>
            <input
              id="ks-handle"
              value={draft.handle}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={21}
              aria-describedby="ks-handle-note"
              onChange={(e) => edit({ handle: e.target.value.replace(/^@/, "").toLowerCase() })}
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </span>
          <p id="ks-handle-note" aria-live="polite" className={cn("text-xs", note.tone === "ok" ? "text-emerald-600" : note.tone === "bad" ? "text-rose-600" : "text-slate-500")}>
            {note.text}
          </p>
        </div>
        <label className="block space-y-1.5">
          <span className={LABEL}>About · optional</span>
          <textarea rows={2} value={draft.about} maxLength={PROFILE_ABOUT_MAX} placeholder="What do you cook?" onChange={(e) => edit({ about: e.target.value })} className={cn(FIELD, "resize-none")} />
        </label>
      </Panel>

      <section aria-label="Who can follow you">
        <h3 className={H2}>Who can follow you</h3>
        <Panel>
          {PRIVACY_MODES.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={draft.privacy === m.id}
              onClick={() => edit({ privacy: m.id })}
              className={cn("pressable flex w-full items-start gap-3 px-4 py-3 text-left", i > 0 && "border-t border-slate-100 ks-dark:border-white/5")}
            >
              <span className={cn("mt-0.5 h-4 w-4 shrink-0 rounded-full border-2", draft.privacy === m.id ? "border-emerald-500 bg-emerald-500 ring-2 ring-inset ring-white ks-dark:ring-[#121821]" : "border-slate-300 ks-dark:border-white/30")} />
              <span>
                <span className="block text-sm font-semibold text-slate-900 ks-dark:text-white">{m.title}</span>
                <span className={MUTED}>{m.sub}</span>
              </span>
            </button>
          ))}
        </Panel>
      </section>

      {profile ? (
        <button type="button" onClick={() => router.push(profileHref(profile.handle))} className="px-1 text-xs font-bold text-emerald-600 ks-dark:text-emerald-400">
          See your public profile ›
        </button>
      ) : null}

      <KsButton type="submit" variant="primary" className="w-full py-3.5 text-sm" disabled={!ready}>
        {saving ? "Saving…" : "Save"}
      </KsButton>
    </form>
  );
}

function KsFollowRequests() {
  const requests = useFollowRequests(true);
  const answer = useAnswerRequest();
  const rows = React.useMemo(() => peopleRows(requests.data), [requests.data]);
  if (requests.loading) return <Loading />;
  if (rows.length === 0) return null;
  return (
    <section aria-label="Follow requests">
      <h3 className={H2}>Follow requests · {rows.length}</h3>
      <Panel>
        {rows.map((row, i) => (
          <div key={row.userId} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-slate-100 ks-dark:border-white/5")}>
            <KsAvatar name={row.name} index={i + 1} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900 ks-dark:text-white">{row.name}</span>
            <KsButton variant="emerald" onClick={() => answer(row, true)}>
              Accept<span className="sr-only"> {row.name}</span>
            </KsButton>
            <KsButton variant="ghost" onClick={() => answer(row, false)}>
              Decline<span className="sr-only"> {row.name}</span>
            </KsButton>
          </div>
        ))}
      </Panel>
    </section>
  );
}

// ── /you/settings: the name your groups see ───────────────────────

export function KsNameScreen() {
  const profile = useProfile();
  const user = profile.data;
  const { client } = useSession();
  const qc = useQueryClient();
  const [draft, setDraft] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const value = draft ?? (user ? user.displayName ?? namePrefill(user.email) : "");
  const canSave = !!user && !saving && cleanDisplayName(value) !== "";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canSave) return;
    const next = nameToSave(user.displayName, value);
    if (next === null) return ksToast("Nothing changed");
    setSaving(true);
    setNotice(null);
    const r = await wrap(() => client.auth.updateProfile({ displayName: next }));
    setSaving(false);
    if (r.ok) {
      applyNewName(qc, r.data.user);
      setDraft(null);
      ksToast(`Saved · ${shownName(r.data.user)}`);
      return;
    }
    const outcome = saveNameOutcome(r.error, r.status);
    if (outcome.kind === "refused") setNotice(outcome.notice.text);
  };

  return (
    <KsYouScreen title="Name your groups see" subtitle="Shown on dishes, splits and members">
      {!user ? (
        <Loading />
      ) : (
        <form onSubmit={save} noValidate className="space-y-4">
          <Panel className="space-y-3 p-4">
            <div className="flex items-center gap-3">
              <KsAvatar name={shownName(user)} index={0} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 ks-dark:text-white">{shownName(user)}</p>
                <p className={cn(MUTED, "truncate")}>{user.email}</p>
              </div>
            </div>
            <label className="block space-y-1.5">
              <span className={LABEL}>Your name</span>
              <input
                value={value}
                maxLength={NAME_MAX}
                autoComplete="name"
                autoCapitalize="words"
                aria-invalid={notice ? true : undefined}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setNotice(null);
                }}
                className={FIELD}
              />
            </label>
            {notice ? <p role="alert" className="text-xs text-rose-600">{notice}</p> : null}
          </Panel>
          <KsButton type="submit" className="w-full py-3.5 text-sm" disabled={!canSave}>
            {saving ? "Saving…" : "Save"}
          </KsButton>
        </form>
      )}
    </KsYouScreen>
  );
}

// ── /you/cooks ────────────────────────────────────────────────────

/** Your cooking: Recipes | Cooks, and your groups. */
export function KsCooksScreen() {
  const router = useKitchenRouter();
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const [list, setList] = React.useState<"recipes" | "cooks">("recipes");
  const dishes = useMyDishes(PROFILE_DISH_DAYS);
  const recipes = useMyRecipes();
  const groups = useGroups();
  const [now] = React.useState(() => new Date());
  const groupNames = React.useMemo(() => new Map((groups.data ?? []).map((g) => [g.id, g.name] as const)), [groups.data]);
  const cooks = React.useMemo(() => (meId ? recentCooks(dishes.dishes, meId, { groupNames, now }) : []), [dishes.dishes, meId, groupNames, now]);
  const recipeRows = React.useMemo(() => (recipes.data ? profileRecipeRows(recipes.data) : []), [recipes.data]);
  const rows =
    list === "recipes"
      ? recipeRows.map((r) => ({ id: r.id, href: r.href, title: r.name, sub: r.meta }))
      : cooks.map((c) => ({ id: c.dishId, href: c.href, title: c.name, sub: cookLine(c) }));
  const loading = list === "recipes" ? recipes.loading : dishes.loading || profile.loading;
  return (
    <KsYouScreen title="My recipes & cooks">
      <KsSegmented
        label="Your cooking"
        value={list}
        onChange={setList}
        options={[
          { id: "recipes", label: "Recipes" },
          { id: "cooks", label: "Cooks" },
        ]}
      />
      {loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty>{list === "recipes" ? "No recipes yet" : "Nothing cooked yet"}</Empty>
      ) : (
        <Panel label={list === "recipes" ? "Recipes" : "Cooks"}>
          {rows.map((r, i) => (
            <button key={r.id} type="button" onClick={() => router.push(r.href)} className={cn("pressable flex w-full items-center gap-3 px-4 py-3 text-left", i > 0 && "border-t border-slate-100 ks-dark:border-white/5")}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400">
                <UtensilsCrossed className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900 ks-dark:text-white">{r.title}</span>
                {r.sub ? <span className={cn(MUTED, "block truncate")}>{r.sub}</span> : null}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />
            </button>
          ))}
        </Panel>
      )}
      {groups.data && groups.data.length > 0 ? (
        <KsButton variant="secondary" className="w-full py-3" onClick={() => router.push("/groups")}>
          Your groups · {groups.data.length} ›
        </KsButton>
      ) : null}
    </KsYouScreen>
  );
}

// ── /you/ai ───────────────────────────────────────────────────────

export function KsAiScreen() {
  const { status, view } = useAiView();
  return (
    <KsYouScreen title="Cookpool AI" subtitle="Today's use and what it may do on this phone">
      {view.notice ? <p role="status" className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-700 ks-dark:bg-amber-500/10 ks-dark:text-amber-300">{view.notice}</p> : null}
      <Panel label="Today" className="space-y-3 p-4">
        {view.state === "loading" ? (
          <div className="h-12 animate-pulse rounded-lg bg-slate-100 ks-dark:bg-white/5" />
        ) : view.state === "failed" ? (
          <div className="flex items-center justify-between">
            <span className={MUTED}>Couldn&apos;t load today&apos;s use</span>
            <KsButton variant="ghost" onClick={status.reload}>Try again</KsButton>
          </div>
        ) : (
          view.today.map((b) => (
            <div key={b.label}>
              <div className="flex justify-between text-sm font-bold text-slate-900 ks-dark:text-white">
                <span>{b.label} today</span>
                <span>{b.text}</span>
              </div>
              <span role="meter" aria-label={b.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.pct} className="mt-2 block h-2 rounded bg-slate-100 ks-dark:bg-white/10">
                <span className={cn("block h-2 rounded", b.full ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${b.pct}%` }} />
              </span>
            </div>
          ))
        )}
        {view.budget ? <p className={MUTED}>{view.budget}</p> : null}
      </Panel>
      <Panel label="Switches">
        {view.switches.map((t, i) => (
          <div key={t.key} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-slate-100 ks-dark:border-white/5")}>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 ks-dark:text-white">{t.label}</span>
              {t.sub ? <span className={MUTED}>{t.sub}</span> : null}
            </span>
            <KsSwitch label={t.label} checked={t.on} onChange={(v) => setAiSwitch(t.key, v)} />
          </div>
        ))}
      </Panel>
      <section aria-label="What gets sent" className="space-y-1 rounded-2xl bg-emerald-50 p-4 text-xs text-slate-700 ks-dark:bg-emerald-500/10 ks-dark:text-slate-300">
        <b className="block text-slate-900 ks-dark:text-white">What gets sent:</b>
        {view.sent.map((l) => (
          <span key={l} className="block">{l}</span>
        ))}
        <span className="block text-slate-500">{AI_SETTINGS_LEAD}</span>
      </section>
    </KsYouScreen>
  );
}

// ── /you/blocked ──────────────────────────────────────────────────

export function KsBlockedScreen() {
  const blocks = useBlocks();
  const block = useBlock();
  const list = blocks.data?.blocks ?? [];
  return (
    <KsYouScreen title="Blocked people" subtitle="You don't see each other anywhere. They aren't told.">
      {blocks.loading ? (
        <Loading />
      ) : blocks.error && !blocks.data ? (
        <Empty>Couldn&apos;t load them.</Empty>
      ) : list.length === 0 ? (
        <Empty>Nobody is blocked</Empty>
      ) : (
        <Panel label="Blocked people">
          {list.map((b, i) => {
            const row = blockedRow(b);
            return (
              <div key={b.userId} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-slate-100 ks-dark:border-white/5")}>
                <KsAvatar name={row.name} index={i + 1} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900 ks-dark:text-white">{row.name}</span>
                  {row.sub ? <span className={cn(MUTED, "block truncate")}>{row.sub}</span> : null}
                </span>
                <KsButton variant="ghost" onClick={() => block(b, false)}>
                  Unblock<span className="sr-only"> {row.name}</span>
                </KsButton>
              </div>
            );
          })}
        </Panel>
      )}
    </KsYouScreen>
  );
}

// ── Screens that host an existing body inside the KS frame ─────────

/** Connected assistants (MC-4): the connect steps and the connected list, in the KS frame. */
export function KsAssistantsScreen() {
  return (
    <KsYouScreen title="Assistants" subtitle="Connect Claude or ChatGPT to your kitchen">
      <Panel className="p-4">
        <AssistantsBody />
      </Panel>
    </KsYouScreen>
  );
}

/** Notifications (PW-6, CV-16): the inbox (with its own back) and this phone's switches behind its gear, in the KS frame. */
export function KsNotificationsPage() {
  return (
    <KsScreen className="font-ks">
      <div className="px-5 pb-10 pt-2">
        <NotificationsScreen />
      </div>
    </KsScreen>
  );
}

/** A cook's profile (CM-5) in the KS frame. */
export function KsPersonPage() {
  return (
    <KsScreen className="font-ks">
      <div className="px-5 pb-10 pt-2">
        <PersonProfileScreen />
      </div>
    </KsScreen>
  );
}
