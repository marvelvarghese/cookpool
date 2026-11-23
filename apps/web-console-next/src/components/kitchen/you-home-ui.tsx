"use client";

import { YouCookingCard } from "./you-cooking-ui";
import * as React from "react";
import Link from "./link";
import { ChevronRight, Pencil } from "lucide-react";
import { cn } from "@/lib/cn";
import { ROW_TITLE, cannotInstallLine } from "@/lib/install";
import { LOOKS, LOOK_KEY, applyLook, parseLook, type Look } from "@/lib/look";
import { SEG_OFF, SEG_ON, SEG_TRACK } from "./rv-look";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "./data";
import { KCard, K_BUTTON_QUIET, K_ROWS, K_SECTION, K_TITLE } from "./kit";
import { BackButton } from "./back-ui";
import { PersonAvatar } from "./sign-in-ui";
import { usePasskeysHere } from "./passkey-ui";
import { IosInstallSheet, useInstall } from "./install-ui";
import { useMyCommunityProfile } from "./community-data";
import { YouCommunity } from "./community-ui";
import { MeCard, useSignOut } from "./you-settings-ui";
import { NAME_AND_HANDLE, SIGN_OUT, personInitials, shownName, youGroups, youSubline, type YouGroup } from "./you";

/**
 * You in the new look (cookpool-revamp RV-6, the `RvYou` board), in the new
 * frame: your avatar, name and @handle; then short grouped lists — Account,
 * Sign-in and security, Cookpool AI, Notifications, This phone's Install
 * when there is something to install, and Help (RV-18) — each row a label and a chevron; and
 * Sign out as quiet red text. Every row opens a page the app already had.
 * Today's frame (prod) keeps `YouSettings`.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const ROW = cn("flex min-h-[54px] w-full items-center gap-3 pl-4 pr-3.5 text-left text-base font-normal text-foreground transition-colors hover:bg-accent", FOCUS);
const CHEVRON = <ChevronRight className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden />;

export function YouHome() {
  const profile = useProfile();
  const mine = useMyCommunityProfile();
  const { runs } = usePasskeysHere();
  const user = profile.data;
  const handle = mine.data?.profile?.handle ?? null;
  const groups = youGroups({ passkeys: runs === true });

  return (
    // RV-18: room under Sign out, so the floating tab bar never covers it (the board's 120 px).
    <div className="flex w-full max-w-xl flex-col gap-[22px] pb-10">
      {/* cookpool-masala TM-16: centred, the avatar's pencil opening your public profile. */}
      <header className="flex flex-col items-center gap-1 pt-2 text-center">
        <Link href="/you/profile" aria-label="Edit your public profile" className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {user ? (
            <PersonAvatar initials={personInitials(user)} className="h-24 w-24 text-[38px] font-medium" />
          ) : (
            <Skeleton className="h-24 w-24 shrink-0 rounded-full" />
          )}
          <span aria-hidden className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full bg-foreground text-background ring-[3px] ring-background">
            <Pencil className="h-3.5 w-3.5" />
          </span>
        </Link>
        {profile.loading ? (
          <Skeleton className="mt-2 h-7 w-40" />
        ) : (
          <h1 className={cn(K_TITLE, "mt-2 max-w-full truncate")}>{user ? shownName(user) : "You"}</h1>
        )}
        {user ? <span className="max-w-full truncate text-sm font-normal text-muted-foreground">{youSubline(handle, user.email)}</span> : null}
      </header>

      {user ? <YouCookingCard meId={user.id} /> : null}

      {profile.error && !user ? (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load your name.</p>
          <Button variant="outline" className={K_BUTTON_QUIET} onClick={profile.reload}>
            Try again
          </Button>
        </KCard>
      ) : null}

      {groups.map((g) => (
        <React.Fragment key={g.id}>
          {/* This phone sits before Help, the board's last group. */}
          {g.id === "help" ? (
            <>
              <AppearanceGroup />
              <InstallGroup />
            </>
          ) : null}
          <YouRowGroup group={g} />
        </React.Fragment>
      ))}

      <YouSignOut />
    </div>
  );
}

function YouRowGroup({ group, children }: { group: Pick<YouGroup, "id" | "title"> & { rows: YouGroup["rows"] }; children?: React.ReactNode }) {
  const id = `you-${group.id}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <h2 id={id} className={K_SECTION}>
        {group.title}
      </h2>
      <ul className={K_ROWS}>
        {group.rows.map((r) => (
          <li key={r.id}>
            <Link href={r.href} className={ROW}>
              <span className="min-w-0 flex-1 truncate">{r.label}</span>
              {CHEVRON}
            </Link>
          </li>
        ))}
        {children}
      </ul>
    </section>
  );
}

/**
 * Appearance (cookpool-kitchen-calm KC-9): System · Light · Dark, on this
 * device. System follows the phone; Light or Dark pins it.
 */
function AppearanceGroup() {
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
  return (
    <section aria-labelledby="you-look" className="flex flex-col gap-2.5">
      <h2 id="you-look" className={K_SECTION}>
        Appearance
      </h2>
      <div role="radiogroup" aria-labelledby="you-look" className={cn(SEG_TRACK, "grid grid-cols-3 gap-1")}>
        {LOOKS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={look === l.id}
            onClick={() => choose(l.id)}
            className={cn("min-h-11 rounded-xl text-[15px] font-medium transition-colors", look === l.id ? SEG_ON : SEG_OFF, FOCUS)}
          >
            {l.label}
          </button>
        ))}
      </div>
    </section>
  );
}

/** This phone: Install the app (PW-2's flow), only while there is something to install. */
function InstallGroup() {
  const { way, userAgent, prompt } = useInstall();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  if (way === null || way === "installed") return null;
  const line = cannotInstallLine(way);
  return (
    <YouRowGroup group={{ id: "phone", title: "This phone", rows: [] }}>
      <li>
        {line ? (
          <div className="flex min-h-[54px] items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1 truncate text-base">{ROW_TITLE}</span>
            <span className="max-w-[55%] truncate text-[13px] text-muted-foreground">{line}</span>
          </div>
        ) : (
          <button type="button" onClick={() => (way === "ios" ? setSheetOpen(true) : void prompt())} className={ROW}>
            <span className="min-w-0 flex-1 truncate">{ROW_TITLE}</span>
            {CHEVRON}
          </button>
        )}
        {way === "ios" ? <IosInstallSheet open={sheetOpen} onOpenChange={setSheetOpen} userAgent={userAgent} /> : null}
      </li>
    </YouRowGroup>
  );
}

/** Sign out: quiet red text, centred; it ends this device's session as before. */
function YouSignOut() {
  const { busy, signOut } = useSignOut();
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      aria-busy={busy || undefined}
      className={cn(
        "flex min-h-11 items-center gap-2 self-center rounded-xl px-4 text-base font-medium text-destructive hover:bg-cp-expired-tint disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      {busy ? <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {SIGN_OUT}
    </button>
  );
}

/**
 * Name and handle (`/you/settings` in the new frame): the name your groups
 * see, with Change your name, and your public profile's @handle, counts and
 * Edit (HandleSetup), with follow requests when it is private.
 */
export function YouNameScreen() {
  const profile = useProfile();
  const user = profile.data;
  return (
    <div className="flex w-full max-w-xl flex-col gap-4">
      <header className="flex items-center gap-1">
        <BackButton />
        <h1 className={K_TITLE}>{NAME_AND_HANDLE}</h1>
      </header>
      {profile.loading ? (
        <Skeleton aria-hidden className="h-40 w-full rounded-cp-card" />
      ) : user ? (
        <MeCard user={user} />
      ) : (
        <KCard className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-muted-foreground">{profile.error?.message ?? "Couldn't load your name."}</p>
          <Button variant="outline" className={K_BUTTON_QUIET} onClick={profile.reload}>
            Try again
          </Button>
        </KCard>
      )}
      <YouCommunity />
    </div>
  );
}
