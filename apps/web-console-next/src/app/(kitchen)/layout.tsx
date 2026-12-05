"use client";

import { useHadSavedData, useSavedDataRestored } from "@/components/shell/saved-data";
import { useWarmTabs } from "@/components/kitchen/warm-tabs-hook";
import { KitchenSplash } from "@/components/kitchen/splash-ui";
import * as React from "react";
import "@/components/canvas/canvas.css";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { newFrame } from "@/lib/features";
import { useRequireAuth } from "@/lib/use-async";
import { markNameAsked, nameAskedFor } from "@/lib/first-run";
import { signingOut } from "@/lib/sign-out";
import { KitchenTabBar } from "@/components/kitchen/tab-bar";
import dynamic from "next/dynamic";
import type { AddAction } from "@/components/kitchen/nav";
import { SessionBar } from "@/components/kitchen/session-bar";
import { DesktopRail, DesktopRightAside, DesktopTopBar } from "@/components/kitchen/desktop-rail";
import { AppNotify } from "@/components/kitchen/notify-device";
import { KitchenLive } from "@/components/kitchen/live-kitchen";
import { BackTrailRecorder } from "@/components/kitchen/back-ui";
import { PageTransitions } from "@/components/kitchen/transition-ui";
import { EdgeSwipeBack, PullToRefresh, TabSwipe } from "@/components/kitchen/gestures-ui";
import { KITCHEN_NEW_LOOK_CLASS, KITCHEN_THEME_CLASSES } from "@/components/kitchen/theme";
import { useKitchenBodyTheme } from "@/components/kitchen/theme-scope";
import { tabBarHidden } from "@/components/kitchen/nav";
import { useProfile } from "@/components/kitchen/data";
import { firstRunRedirect } from "@/components/kitchen/first-run-name";
import { KsToastRoot } from "@/components/ks/toast";

/**
 * Cookpool, the consumer app (epic cookpool-kitchen, CP-5), beside the admin
 * console's `(app)` shell. Mobile first: below 900px one column with a fixed
 * bottom tab bar (Home · Pantry · + Add · Groups · People); from 900px a left
 * sidebar with the same destinations. Home and Groups lay out in three
 * columns from 1280px, so they take the room beside the sidebar (CP-23).
 *
 * Every page needs a session: without one the person goes to sign-in and comes
 * back here afterwards (`returnHere`), which is what lets a join link survive
 * signing in. When the API stops accepting the session (a 401 on any request),
 * the token is cleared and sign-in says "You were signed out" before bringing
 * the person back (SI-5). The frame paints at once; pages mount when the
 * session is ready.
 *
 * Every screen that is not a tab has one back control (PW-3, back-ui.tsx):
 * the frame keeps count of the screens it has shown, so Back goes back to
 * them, or to the screen's parent when it was opened straight from outside.
 *
 * Someone who signed in before the Name step existed (SI-6) and still has no
 * name is sent to it once, from whatever kitchen page they open, and comes
 * back there; see `useAskForNameOnce`.
 *
 * Signed in, `AppNotify` keeps the icon badge on Home's to-do count and
 * this device's push subscription on the server (cookpool-app PW-6), and
 * `KitchenLive` keeps a socket on each kitchen so others' writes show at once
 * (cookpool-on-spliteco SX-5).
 *
 * The frame's gestures (PW-7, gestures-ui.tsx): the lists pull to refresh in
 * `<main>`, and on the installed iPhone a swipe from the left edge goes back
 * by the back control's rule, sliding `<main>` away. Sheets drag away by
 * themselves (the shared sheet). In the new frame, a sideways swipe on a
 * tab's root goes to the tab beside it (RV-9, `TabSwipe`).
 *
 * The palette and font are scoped to this tree (`.cookpool`; dark only in the new look); the
 * classes also go on <body> while this layout is mounted, so portalled UI —
 * the Add sheet, dialogs, toasts — matches. The admin console is untouched.
 *
 * THE NEW FRAME (cookpool-recipes RC-2, `newFrame()`: everywhere but prod):
 * the tab bar and the sidebar list Home · Pantry · Cook · Money · You, with
 * no + Add (and no Add sheet), and while a cooking session is open the
 * session's bar sits above the tab bar (`SessionBar`, RC-6; the sidebar's
 * footer from 900px). It is decided in the browser once the session is
 * ready, so the prerendered frame is the same for both.
 *
 * THE NEW LOOK (cookpool-revamp RV-2): in the new frame the wrapper and <body>
 * also get `KITCHEN_NEW_LOOK_CLASS`, so the palette follows the device into
 * dark mode; it is read at mount, before the session is ready, so the frame
 * turns dark as early as it can (the prerendered skeleton is light).
 *
 * PAGE TRANSITIONS (cookpool-recipes RC-11, new frame only): every step
 * between screens animates by its kind with the View Transitions API
 * (`PageTransitions`, transition-ui.tsx), while the tab bar, the sidebar and
 * the session bar stay put (`data-vt-keep`).
 *
 * THE DESKTOP FRAME (cookpool-desktop DK-2): from 1024px the new frame is a
 * row — the sticky 248px rail (`DesktopRail`: the four places, the +, the
 * session bar, the avatar) and the page beside it, capped at 1280px. The
 * floating tab bar hides, and `data-tabbar` reserves no bottom room
 * (globals.css). Below 1024px nothing changes.
 */
export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  const signedIn = useRequireAuth({ returnHere: true, signOutOnUnauthorized: true });
  // cookpool-native NV-4: pages mount once this account's saved data is back (a few ms), so they paint with it.
  const restored = useSavedDataRestored();
  const hadSaved = useHadSavedData();
  const ready = signedIn && restored;
  // Read only where `ready` (the browser, after hydration): the host names the environment.
  const frameNew = ready && newFrame();
  const pathname = usePathname();
  // The query (Cooked! is `?cooked=1`) is read in a Suspense'd probe, so the page stays static.
  const [search, setSearch] = React.useState("");
  const barHidden = tabBarHidden(frameNew, pathname, search);
  useAskForNameOnce(ready);
  // cookpool-native NV-4: the other tabs' data, fetched once the phone is idle.
  useWarmTabs(ready);
  const [addOpen, setAddOpen] = React.useState(false);
  // The sheet mounts (and its chunk loads) the first time it is asked for, then stays for its closing slide.
  const [addAsked, setAddAsked] = React.useState(false);
  if (addOpen && !addAsked) setAddAsked(true);
  const openAdd = React.useCallback(() => setAddOpen(true), []);
  // TM-4: the + menu's Paid a bill opens the sheet straight at its group picker.
  const [addPick, setAddPick] = React.useState<AddAction | null>(null);
  const pickBill = React.useCallback((action: AddAction) => {
    setAddPick(action);
    setAddOpen(true);
  }, []);
  const onAddOpenChange = React.useCallback((next: boolean) => {
    setAddOpen(next);
    if (!next) setAddPick(null);
  }, []);
  const frame = React.useRef<HTMLDivElement>(null);
  const main = React.useRef<HTMLElement>(null);

  const newLook = useNewLook();
  useKitchenBodyTheme(newLook);

  return (
    // `overflow-x-clip`: nothing in the frame widens the page — not even `<main>` while
    // the edge swipe slides it away, which would let the phone pan or zoom out (PW-7).
    <div
      ref={frame}
      data-tabbar={frameNew ? (barHidden ? "hidden" : "shown") : undefined}
      data-steady={frameNew ? "true" : undefined}
      className={cn(
        ...KITCHEN_THEME_CLASSES,
        newLook && KITCHEN_NEW_LOOK_CLASS,
        "flex h-dvh flex-col overflow-hidden bg-[var(--sw-bg-page)] text-[var(--sw-fg)]",
      )}
    >
      <React.Suspense fallback={null}>
        <SearchProbe onSearch={setSearch} />
      </React.Suspense>
      <a
        href="#kitchen-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[4px] focus:bg-[var(--sw-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* SplitEco 50px desktop top bar (md+) */}
      {ready ? <DesktopTopBar /> : <div aria-hidden className="hidden h-[50px] shrink-0 bg-[var(--sw-teal)] md:block" />}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex w-full max-w-[1110px] items-start">
          {/* SplitEco 200px sticky left navigation (md+) */}
          {!ready ? (
            <aside aria-hidden className="sticky top-0 hidden h-[calc(100dvh-50px)] w-[200px] shrink-0 md:block" />
          ) : (
            <DesktopRail onPickBill={pickBill} />
          )}

          {/* SplitEco center column: crisp bordered surface on desktop, full-bleed on mobile */}
          <main
            ref={main}
            id="kitchen-main"
            className={cn(
              "min-w-0 flex-1 bg-[var(--sw-bg)]",
              "min-h-dvh md:min-h-[calc(100dvh-50px)] md:border-x md:border-[var(--sw-line)] md:shadow-[0_0_12px_rgba(0,0,0,0.08)]",
              "px-[var(--cp-gutter)] pt-[calc(env(safe-area-inset-top)+8px)] [--cp-gutter:16px] md:pt-4",
              "pb-[calc(env(safe-area-inset-bottom)+7.5rem)] md:pb-10",
            )}
          >
            <PullToRefresh surface={main} enabled={ready}>
              {ready ? children : null}
            </PullToRefresh>
          </main>

          {/* SplitEco 220px contextual right sidebar (lg+) */}
          {ready ? <DesktopRightAside /> : <aside aria-hidden className="hidden w-[220px] shrink-0 lg:block" />}
        </div>
      </div>

      <KitchenSplash ready={ready} frameNew={frameNew} hadSaved={hadSaved} />
      {frameNew ? <SessionBar /> : null}
      {ready && !barHidden ? <KitchenTabBar onAdd={openAdd} addOpen={addOpen} newFrame={frameNew} onPickBill={pickBill} /> : null}
      {ready && addAsked ? <AddSheet open={addOpen} onOpenChange={onAddOpenChange} initialPick={addPick} /> : null}
      {/* The Shared Kitchen toast (KS-2): `ksToast()` from any screen, above the tab bar. */}
      {ready ? <KsToastRoot /> : null}
      {ready ? <AppNotify /> : null}
      {/* The live kitchen (SX-5): every kitchen's events re-read its screens. */}
      {ready ? <KitchenLive /> : null}
      {ready ? <EdgeSwipeBack frame={frame} page={main} /> : null}
      {/* Swiping between the five tabs on a phone (RV-9), in the new frame only. */}
      {frameNew ? <TabSwipe page={main} /> : null}
      {/* What Back may go back to (PW-3): the screens this frame has shown. */}
      <BackTrailRecorder />
      {/* Page transitions on phones (RC-11), in the new frame only: after the trail, whose counts they read. */}
      {frameNew ? <PageTransitions /> : null}
    </div>
  );
}

/** Reports the page's query (`?cooked=1` hides the tab bar on Cooked!); inside Suspense, as `useSearchParams` needs. */
function SearchProbe({ onSearch }: { onSearch: (search: string) => void }) {
  const search = useSearchParams()?.toString() ?? "";
  React.useEffect(() => onSearch(search), [search, onSearch]);
  return null;
}

/**
 * Whether this page shows the new look (`newFrame()`, RV-2): false while
 * prerendered and on the first render, so hydration matches, then read once.
 */
function useNewLook(): boolean {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => setOn(newFrame()), []);
  return on;
}

/**
 * The once-only ask (SI-6): a profile that was read and has no name, on a
 * device that has not asked this person yet, goes to the Name step
 * (`/login?step=name&next=<this page>`). The device remembers the ask before
 * leaving, so the step's own checks — a failed read sends the person straight
 * back — can never loop; a failed read here asks nothing.
 */
// cookpool-native NV-5: today's frame's pieces (the + Add sheet, the 900px
// sidebar) are their own chunks. The new frame never draws the sidebar and
// never opens this sheet (its + is the tab bar's menu), so it never loads
// them; today's frame loads the sheet the first time + is tapped.
const AddSheet = dynamic(() => import("@/components/kitchen/add-sheet").then((m) => m.AddSheet), { ssr: false });

function useAskForNameOnce(ready: boolean): void {
  const router = useRouter();
  const profile = useProfile({ enabled: ready });
  React.useEffect(() => {
    if (!ready || signingOut()) return;
    const user = profile.data;
    const read = profile.error ? { ok: false as const, status: 0 } : user ? { ok: true as const, user } : null;
    const { pathname, search, hash } = window.location;
    const to = firstRunRedirect(read, nameAskedFor(), `${pathname}${search}${hash}`);
    if (!to || !user) return;
    markNameAsked(user.id);
    router.replace(to);
  }, [ready, profile.data, profile.error, router]);
}
