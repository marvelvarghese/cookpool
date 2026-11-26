"use client";

import * as React from "react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/components/kitchen/data";
import { KCard, K_BUTTON, K_QUIET } from "@/components/kitchen/kit";
import { BackButton } from "@/components/kitchen/back-ui";
import { InstallRow } from "@/components/kitchen/install-ui";
import { NotificationsRow } from "@/components/kitchen/notify-ui";
import { SecurityRow } from "@/components/kitchen/passkey-ui";
import { MeCard, SignInWays, useSignOut } from "./you-me-ui";
import { newFrame } from "@/lib/features";
import {
  SIGN_OUT_DEVICE,
  SIGN_OUT_PHONE,
  YOU_TITLE } from "@/components/kitchen/you";

/**
 * You (Cookpool SI-6, design §7, the `Account` artboard; SM-15 under the
 * seven rules — no sentences under the name or under sign-out, "Last used"
 * only when there is a choice): your initials, name and email; "Change your
 * name" in place (Save · Cancel), which every group sees at once; "How you
 * sign in"; and "Sign out of this phone", which ends this device's session
 * and opens the sign-in page.
 *
 * Home's avatar opens it on a phone, the sidebar's "Me" from 900px; the
 * phone tab bar is unchanged. Sign out works even when the profile cannot be
 * read.
 *
 * "Install the app" (cookpool-app PW-2) sits above sign-out: the same flow
 * as Home's card, there any time, and gone in the installed app.
 *
 * "Notifications" (PW-6) opens You → Notifications; signing out removes this
 * device's push subscription first (`forgetPush`).
 *
 * Since cookpool-recipes RC-2 this is today's `/you` (what prod shows) and,
 * in the new frame, `/you/settings`, which You's gear opens: there it is
 * titled Settings and has its Back at every width (it is under You, not a
 * destination of its own).
 */
export function YouSettings({ title = YOU_TITLE, sub = false }: { title?: string; sub?: boolean } = {}) {
  const profile = useProfile();
  const user = profile.data;

  return (
    <div className="flex w-full max-w-xl flex-col gap-4 min-[900px]:gap-5">
      <header className="flex items-center gap-2">
        {/* From 900px You is the sidebar's "Me", a destination like the tabs: no Back there. */}
        <BackButton className={sub ? undefined : "min-[900px]:hidden"} />
        <h1 className="text-2xl font-medium tracking-[-0.02em] min-[900px]:text-[26px]">{title}</h1>
      </header>

      {profile.loading ? (
        <MeSkeleton />
      ) : user ? (
        <>
          <MeCard user={user} />
          <SignInWays email={user.email} />
          {/* You → Sign-in and security (PK-4), only where passkeys run. */}
          <SecurityRow />
        </>
      ) : (
        <KCard className="flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
          <div className="min-w-0">
            <h2 className="text-base font-medium">Couldn&apos;t load your name</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{profile.error?.message ?? "Try again in a moment."}</p>
          </div>
          <Button variant={newFrame() ? "ghost" : "outline"} className={cn(K_BUTTON, newFrame() && K_QUIET)} onClick={profile.reload}>
            Try again
          </Button>
        </KCard>
      )}

      <NotificationsRow />


      <InstallRow />

      <SignOut />
    </div>
  );
}

/** Today's frame's outlined secondary button (prod). */
function SignOut() {
  const { busy, signOut } = useSignOut();

  return (
    <section aria-labelledby="you-out" className="flex flex-col gap-2.5 pt-1">
      <h2 id="you-out" className="sr-only">
        Sign out
      </h2>
      <Button
        type="button"
        variant={newFrame() ? "ghost" : "outline"}
        loading={busy}
        onClick={signOut}
        className={cn(
          "h-[54px] gap-2.5 rounded-2xl text-base font-medium text-destructive hover:bg-cp-expired-tint hover:text-destructive",
          // The new frame's quiet tint (RV-23): the expired tint, no outline; today's keeps its outlined card.
          newFrame() ? "border-0 bg-cp-expired-tint shadow-none hover:bg-cp-expired-tint/80" : "border-border bg-card",
        )}
      >
        {busy ? null : <LogOut className="h-5 w-5" strokeWidth={2} aria-hidden />}
        <span className="min-[900px]:hidden">{SIGN_OUT_PHONE}</span>
        <span className="hidden min-[900px]:inline">{SIGN_OUT_DEVICE}</span>
      </Button>
    </section>
  );
}

function MeSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-cp-card bg-card shadow-cp-card p-5">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-[60px] w-[60px] rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-52 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-[46px] w-full rounded-[14px]" />
      </div>
      <Skeleton className="h-36 w-full rounded-3xl" />
    </div>
  );
}
