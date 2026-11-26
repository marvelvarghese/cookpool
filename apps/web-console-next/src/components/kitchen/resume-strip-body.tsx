"use client";

import Link from "./link";
import { CookingPot } from "lucide-react";
import { cn } from "@/lib/cn";
import { useCookSession } from "@/lib/cook-session-store";
import { sessionBarView } from "./cook-session";
import { useNow } from "./cook-session-ui";
import { resumeMeta, resumeStep } from "./new-home-look";
import { RING } from "./new-home-parts-ui";

/** The cooking session you left, as Home's strip: the pot, its name, "12 min · 3 of 7 in" and Resume. */
export function ResumeStripBody({ meId }: { meId: string | null }) {
  const session = useCookSession(meId);
  const now = useNow(30_000);
  const view = sessionBarView(session, now);
  if (!view) return null;
  return (
    <Link
      href={view.href}
      aria-label={`Resume ${view.name}`}
      className={cn("flex min-h-[68px] items-center gap-3 rounded-[20px] bg-cp-cook-bg py-2.5 pl-3.5 pr-2.5 text-cp-cook-ink", RING)}
    >
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-cp-cook text-cp-on-cook">
        <CookingPot className="h-[22px] w-[22px]" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-base font-medium">{view.name}</span>
        <span className="truncate text-[13px] font-normal opacity-85 cp-dark:opacity-75">{resumeMeta(view.meta, session ? resumeStep(session) : null)}</span>
      </span>
      <span aria-hidden className="inline-flex min-h-11 shrink-0 items-center rounded-[14px] bg-cp-cook px-4 text-[15px] font-medium text-cp-on-cook">
        Resume
      </span>
    </Link>
  );
}
