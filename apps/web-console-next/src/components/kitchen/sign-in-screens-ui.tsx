"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { newFrame } from "@/lib/features";
import { SPLITECO_BUSY, SPLITECO_BUTTON, SPLITECO_HELPER, TERMS_LEAD, termsHref, type SignInNotice } from "./sign-in";
import { CANT_SIGN_IN } from "./sign-in-screens";
import { NoticeBox, SIGN_IN_PRIMARY, SignInMark } from "./sign-in-ui";

/**
 * The getting-in screens' pieces (Cookpool PK-3), after the canvas row
 * "Getting in": the phone's green welcome panel (`AuthWelcome`), the one
 * Continue with SplitEco start (SX-3) and the back bar. Inside the
 * `.cookpool` theme only.
 */

/**
 * SplitEco-style clean mobile welcome header in Cookpool's Tamarind palette (TSK-5):
 * centered brand mark + 28px semibold headline, no heavy rounded hero blob.
 */
export function WelcomeHero({ title, className }: { title: string; className?: string }) {
  return (
    <section
      aria-label="Cookpool"
      className={cn(
        "flex flex-col items-center gap-4 border-b border-[var(--sw-line)] bg-[var(--sw-bg)] px-6 pb-6 pt-[calc(env(safe-area-inset-top)+32px)] text-center text-[var(--sw-fg)]",
        className,
      )}
    >
      <SignInMark large />
      <h1 id="sign-in-title" className="text-[26px] font-semibold leading-tight tracking-[-0.01em]">
        {title}
      </h1>
    </section>
  );
}

/**
 * "Can't sign in?" and the one helper line, the terms ("…the Terms and
 * Privacy.", RV-23), at the foot of the form. Terms and Privacy are links (RV-18): there is no page of
 * their own yet, so both open Can't sign in?'s Privacy and terms section,
 * keeping the sign-in's `next` (`helpHref` carries it).
 */
export function SignInFooter({ helpHref, className }: { helpHref: string; className?: string }) {
  const terms = termsHref(helpHref);
  // Ink at 500, not underlined (the board, RV-23).
  const link = "rounded font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className={cn("flex flex-col items-center gap-1 text-center", className)}>
      <Link
        href={helpHref}
        className="flex min-h-11 items-center rounded-lg text-[15px] font-medium text-cp-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {CANT_SIGN_IN}
      </Link>
      <span className="text-xs font-normal leading-[1.45] text-muted-foreground">
        {TERMS_LEAD}
        <Link href={terms} className={link}>
          Terms
        </Link>
        {" and "}
        <Link href={terms} className={link}>
          Privacy
        </Link>
        .
      </span>
    </div>
  );
}

/**
 * Whether the sign-in pages wear the new look's dark mode (RV-6): where
 * `newFrame()` is true (stage first), read after mount so the prerendered
 * file and the first render match. Sign-in has no raw colours left, so it
 * reads in both themes; prod stays light until the new frame ships there.
 */
export function useSignInNewLook(): boolean {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => setOn(newFrame()), []);
  return on;
}

/** The bar above Can't sign in?: Back, and a label in the middle. */
export function BackBar({ label, onBack, href }: { label?: string; onBack?: () => void; href?: string }) {
  const cls =
    "grid h-11 w-11 place-items-center rounded-[14px] text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const icon = <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden />;
  return (
    <div className="flex items-center justify-between">
      {href ? (
        <Link href={href} aria-label="Back" className={cls}>
          {icon}
        </Link>
      ) : (
        <button type="button" aria-label="Back" onClick={onBack} className={cls}>
          {icon}
        </button>
      )}
      {label ? <span className="text-[13px] font-medium text-muted-foreground">{label}</span> : null}
      <span aria-hidden className="w-11" />
    </div>
  );
}

/**
 * Sign in's start (SX-3): the one button, Continue with SplitEco, its helper
 * line, any notice, and the footer. The button leaves the app for SplitEco
 * (a top-level navigation), so it stays busy until the page unloads.
 */
export function SplitEcoStart({
  title,
  available,
  busy,
  onContinue,
  notice,
  helpHref,
}: {
  /** The desktop title beside the panel ("Sign in", or the join headline). */
  title: string;
  /** Whether the API lists SplitEco; null while the list is loading. */
  available: boolean | null;
  busy: boolean;
  onContinue: () => void;
  notice: SignInNotice | null;
  helpHref: string;
}) {
  return (
    <section className="flex flex-1 flex-col gap-4">
      <h1
        id="sign-in-title-desktop"
        className="mt-1 hidden text-[30px] font-medium leading-[1.15] tracking-[-0.025em] min-[900px]:block"
      >
        {title}
      </h1>
      <div className="flex flex-col gap-3">
        <Button
          type="button"
          onClick={onContinue}
          disabled={available === false}
          loading={busy || available === null}
          className={SIGN_IN_PRIMARY}
        >
          {busy ? SPLITECO_BUSY : SPLITECO_BUTTON}
        </Button>
        <p className="text-center text-[13px] leading-[1.45] text-muted-foreground">{SPLITECO_HELPER}</p>
        {notice ? <NoticeBox notice={notice} /> : null}
      </div>
      <SignInFooter helpHref={helpHref} className="mt-auto pt-2" />
    </section>
  );
}
