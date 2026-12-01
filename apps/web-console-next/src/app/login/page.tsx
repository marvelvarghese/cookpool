"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { JoinPreviewPublic } from "@saas/contracts/membership";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { readStoredToken, useSession } from "@/lib/session";
import { nameStepFrom, postLoginDestination, signedOutFrom } from "@/lib/safe-next";
import { rememberJoinAfterSignIn, rememberLoginNext } from "@/lib/login-return";
import { markNameAsked } from "@/lib/first-run";
import { applyNewName } from "@/components/kitchen/data";
import { Skeleton } from "@/components/ui/skeleton";
import { KITCHEN_NEW_LOOK_CLASS, KITCHEN_THEME_CLASSES } from "@/components/kitchen/theme";
import { useKitchenBodyTheme } from "@/components/kitchen/theme-scope";
import {
  INITIAL_SIGN_IN,
  SIGNED_OUT_NOTICE,
  SPLITECO_PROVIDER_ID,
  SPLITECO_UNAVAILABLE_NOTICE,
  canSaveName,
  cleanDisplayName,
  desktopTitle,
  joinCard,
  joinCodeFromNext,
  nameCheck,
  nameStepAction,
  oauthReturnTo,
  offersSplitEco,
  saveNameOutcome,
  signInReducer,
} from "@/components/kitchen/sign-in";
import { heroTitle, helpPathFor } from "@/components/kitchen/sign-in-screens";
import { JoinCardSkeleton, JoinCardView, NameStep, NoticeBox, PitchPanel, SignInMark } from "@/components/kitchen/sign-in-ui";
import { SplitEcoStart, WelcomeHero, useSignInNewLook } from "@/components/kitchen/sign-in-screens-ui";

/**
 * Sign-in (Cookpool SI-5, SX-3): one page for Cookpool and the admin
 * console, phone first, with the green panel beside the form from 900px.
 * Since SX-3 there is one way in: Continue with SplitEco, a top-level
 * navigation to identity-worker's `/v1/auth/oauth/spliteco/start`, which
 * comes back on `/auth/callback` with the session (or an error). Email
 * codes, Google, passkeys and the developer token form are gone.
 *
 * `?next=` (a same-origin path, `safeNextPath`) is where sign-in returns; it
 * rides in the returnTo and in this tab's storage. A join link
 * (`/join/{code}`) also shows its group from the signed-out preview (SI-4)
 * and comes back already joined. `?expired=1` says the session ended.
 *
 * The Name step (SI-6, design §7): the callback and the kitchen's once-only
 * ask come back here as `?step=name`: the page reads the profile and asks
 * "What should your groups call you?", or goes straight on when there is a
 * name, when the read fails (never a trap), or to the start when the token is
 * no longer accepted.
 */

type JoinLookup =
  | { state: "none" }
  | { state: "loading" }
  | { state: "found"; preview: JoinPreviewPublic }
  | { state: "missing" };

/** What the page reads from its address. */
type LoginParams = Pick<URLSearchParams, "get" | "toString">;

const NO_PARAMS: LoginParams = new URLSearchParams();

/**
 * The page is a prerendered file (Cookpool SM-2), and its address's query is
 * only known in the browser: the file holds the page as it is with no query,
 * and the browser renders it with the real one (`useSearchParams` under a
 * Suspense boundary is how Next allows that in a static page).
 */
export default function LoginPage() {
  return (
    <React.Suspense fallback={<SignInPage params={NO_PARAMS} />}>
      <SignInWithQuery />
    </React.Suspense>
  );
}

function SignInWithQuery() {
  return <SignInPage params={useSearchParams()} />;
}

function SignInPage({ params }: { params: LoginParams }) {
  // RV-6: dark follows the device where the new frame is on (stage first).
  const newLook = useSignInNewLook();
  useKitchenBodyTheme(newLook);
  const router = useRouter();
  const rawNext = params.get("next");
  const signedOut = signedOutFrom(params.toString());
  const askedForName = nameStepFrom(params.toString());
  const joinCode = React.useMemo(() => joinCodeFromNext(rawNext), [rawNext]);
  const destination = postLoginDestination(rawNext);
  const { client, target, setToken } = useSession();
  const qc = useQueryClient();

  // The effects below must not re-run because the session replaced the client, so they read it through a ref.
  const clientRef = React.useRef(client);
  clientRef.current = client;

  // Whether the API lists SplitEco: null while asking.
  const [splitEco, setSplitEco] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    setSplitEco(null);
    void wrap(() => clientRef.current.auth.listOAuthProviders()).then((r) => {
      if (!cancelled) setSplitEco(offersSplitEco(r.ok ? r.data.providers : []));
    });
    return () => {
      cancelled = true;
    };
  }, [target.url]);

  const [join, setJoin] = React.useState<JoinLookup>(() => (joinCode ? { state: "loading" } : { state: "none" }));
  React.useEffect(() => {
    if (!joinCode) {
      setJoin({ state: "none" });
      return;
    }
    let cancelled = false;
    setJoin({ state: "loading" });
    void wrap(() => clientRef.current.memberships.previewJoinPublic(joinCode)).then((r) => {
      if (cancelled) return;
      // A 404 (unknown or rotated code) — or any failure — shows nothing special.
      setJoin(r.ok ? { state: "found", preview: r.data } : { state: "missing" });
    });
    return () => {
      cancelled = true;
    };
  }, [joinCode, target.url]);

  const [state, dispatch] = React.useReducer(signInReducer, INITIAL_SIGN_IN);

  // `?step=name` (SI-6): someone already signed in whose profile may have no
  // name. Read it once; until then the form waits. No token here means no
  // session: the page is the plain sign-in page.
  const [checkingName, setCheckingName] = React.useState(askedForName);
  // The session ended while on the page (a 401 on the Name step).
  const [sessionEnded, setSessionEnded] = React.useState(false);
  React.useEffect(() => {
    if (!askedForName) return;
    if (!readStoredToken()) {
      setCheckingName(false);
      return;
    }
    let cancelled = false;
    void wrap(() => clientRef.current.auth.getProfile()).then((r) => {
      if (cancelled) return;
      // What was read is the freshest copy: the page `next` opens paints from it.
      if (r.ok) qc.setQueryData(qk.profile(), r.data.user);
      const check = nameCheck(r.ok ? { ok: true, user: r.data.user } : { ok: false, status: r.status });
      if (check.kind === "go") {
        router.replace(destination);
        return;
      }
      if (check.kind === "ask") {
        markNameAsked(check.userId);
        dispatch({ type: "ask_name", email: check.email });
      } else {
        setToken(null);
        setSessionEnded(true);
      }
      setCheckingName(false);
    });
    return () => {
      cancelled = true;
    };
    // Once per visit (router, setToken, qc and the destination are stable for it).
  }, [askedForName]);

  const nameRef = React.useRef<HTMLInputElement>(null);
  const preview = join.state === "found" ? join.preview : null;
  const [leaving, setLeaving] = React.useState(false);

  /** The join page may join at once only if this person saw the group's card. */
  const rememberJoin = () => {
    if (joinCode && join.state === "found") rememberJoinAfterSignIn(joinCode);
  };

  const saveName = async () => {
    const displayName = cleanDisplayName(state.name);
    if (!canSaveName(state)) return;
    dispatch({ type: "busy", busy: "save" });
    const r = await wrap(() => client.auth.updateProfile({ displayName }));
    if (r.ok) {
      // Home, People and the group's members show it at once.
      applyNewName(qc, r.data.user);
      // "Join Flat 4B" is a yes to joining: the join page joins without asking again.
      rememberJoin();
      router.replace(destination);
      return;
    }
    const outcome = saveNameOutcome(r.error, r.status);
    if (outcome.kind === "signed_out") {
      setToken(null);
      setSessionEnded(true);
      dispatch({ type: "back" });
      return;
    }
    dispatch({ type: "name_refused", notice: outcome.notice });
  };

  /** Continue with SplitEco: leave for SplitEco, back on `/auth/callback`. */
  const startSplitEco = () => {
    if (leaving || splitEco !== true) return;
    setLeaving(true);
    // The round trip leaves the app: `next` rides in the returnTo and in this
    // tab's storage; the callback re-checks whichever it reads.
    rememberLoginNext(rawNext);
    rememberJoin();
    window.location.href = client.auth.oauthStartUrl(SPLITECO_PROVIDER_ID, oauthReturnTo(window.location.origin, rawNext));
  };

  // Back from SplitEco with the browser's Back button restores this page from
  // the cache, still "leaving": let the button work again.
  React.useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const joinLoading = join.state === "loading";
  const naming = state.step === "name";
  const starting = !naming && !checkingName;

  return (
    <div className={cn(...KITCHEN_THEME_CLASSES, newLook && KITCHEN_NEW_LOOK_CLASS, "min-h-dvh bg-background text-foreground min-[900px]:flex")}>
      <PitchPanel title={heroTitle(null)} className="hidden min-[900px]:flex" />

      <div className="flex min-h-dvh flex-col min-[900px]:flex-[1_1_420px]">
        {starting ? <WelcomeHero title={heroTitle(preview)} className="min-[900px]:hidden" /> : null}

        <main
          className={cn(
            "flex flex-1 justify-center px-[18px] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]",
            starting ? "pt-5" : "pt-[calc(env(safe-area-inset-top)+1rem)]",
            "min-[900px]:items-center min-[900px]:px-6 min-[900px]:py-10",
          )}
        >
          <div className="flex w-full max-w-md flex-col gap-4 min-[900px]:max-w-[26rem]">
            {!starting ? <SignInMark className="min-[900px]:hidden" /> : null}

            {(signedOut || sessionEnded) && starting ? <NoticeBox notice={{ tone: "info", text: SIGNED_OUT_NOTICE }} /> : null}

            {joinLoading ? (
              <JoinCardSkeleton />
            ) : preview ? (
              <JoinCardView card={joinCard(preview, { joining: naming || checkingName })} />
            ) : null}

            {checkingName ? (
              <div role="status" className="space-y-3 px-0.5 pt-1.5">
                <span className="sr-only">Checking your account…</span>
                <Skeleton aria-hidden className="h-4 w-40" />
                <Skeleton aria-hidden className="h-8 w-full" />
                <Skeleton aria-hidden className="h-8 w-2/3" />
                <Skeleton aria-hidden className="mt-4 h-[52px] w-full rounded-[14px]" />
              </div>
            ) : naming ? (
              <NameStep
                name={state.name}
                onName={(value) => dispatch({ type: "name", value })}
                onSubmit={() => void saveName()}
                onLater={() => router.replace(destination)}
                action={nameStepAction(preview)}
                canSave={canSaveName(state)}
                saving={state.busy === "save"}
                saveFailed={state.nameSaveFailed}
                notice={state.notice}
                inputRef={nameRef}
              />
            ) : (
              <SplitEcoStart
                title={desktopTitle(preview)}
                available={splitEco}
                busy={leaving}
                onContinue={startSplitEco}
                notice={splitEco === false ? { tone: "error", text: SPLITECO_UNAVAILABLE_NOTICE } : null}
                helpHref={helpPathFor(rawNext)}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
