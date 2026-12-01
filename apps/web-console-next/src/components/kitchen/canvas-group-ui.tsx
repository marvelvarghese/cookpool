"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { JoinPreview } from "@saas/contracts/membership";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { qk, useApiQuery } from "@/lib/query";
import { recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { CV_SCREEN_TITLE } from "../canvas/kit";
import { useBack } from "./back-ui";
import { useKitchenRouter } from "./transition-ui";
import { joinFailureKind, type JoinFailure } from "./join-code";
import { groupPageHref, joinError, joinSub } from "./canvas-group";

// Money's group drawer and its New group / Join panels went with the Money
// pages (SX-2); a group's settings are its own page
// (`/groups/{slug}/settings`) and Groups has New group and Join with link.

/**
 * A join link's page in the new frame (`/join/<code>`, CV-17): the Main
 * board's Join, as a pushed screen — the round Back, "Join a group", the group
 * it opens with Join (or Open), or the red card. Arriving from sign-in it
 * joins at once and opens the group (`auto`, SI-5).
 */
export function CanvasJoinScreen({ code, auto }: { code: string | null; auto: boolean }) {
  const back = useBack();
  const router = useKitchenRouter();
  return (
    <div data-join="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-3">
      <header className="mb-1 flex items-center gap-3">
        <button type="button" onClick={back} aria-label="Back" className="cv-press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <h1 className={CV_SCREEN_TITLE}>Join a group</h1>
      </header>
      {code ? <JoinFound code={code} auto={auto} onJoined={() => {}} /> : <JoinRed kind="not_found" />}
      <button type="button" onClick={() => router.push("/groups?join=1")} className="cv-press flex h-11 items-center justify-center text-[14px] font-extrabold text-muted-foreground">
        Enter a code
      </button>
    </div>
  );
}

function JoinRed({ kind }: { kind: JoinFailure | "bad" }) {
  const e = joinError(kind);
  return (
    <div role="alert" className="rounded-[18px] bg-[hsl(var(--cp-owe-tint))] p-3.5 text-[hsl(var(--cp-owe))]">
      <div className="text-[15px] font-extrabold">{e.title}</div>
      <div className="mt-0.5 text-[12px] font-semibold">{e.body}</div>
    </div>
  );
}

function JoinFound({ code, onJoined, auto = false }: { code: string; onJoined: () => void; auto?: boolean }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const router = useKitchenRouter();
  const preview = useApiQuery<JoinPreview>(qk.joinPreview(code), () => wrap(() => client.memberships.previewJoin(code)));
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<JoinFailure | null>(null);
  // From sign-in (SI-5, the link's page): the person already saw this group, so it joins once, with no second tap.
  const autoStarted = React.useRef(false);
  const joinRef = React.useRef<() => Promise<void>>(async () => {});
  React.useEffect(() => {
    if (!auto || autoStarted.current || !preview.data) return;
    autoStarted.current = true;
    void joinRef.current();
  }, [auto, preview.data]);

  if (preview.loading) return <p className="py-3 text-center text-[13px] font-semibold text-muted-foreground">Checking the link…</p>;
  if (preview.error) return <JoinRed kind={preview.error.code === "not_found" ? "not_found" : "error"} />;
  if (failed) return <JoinRed kind={failed} />;
  const g = preview.data!;
  const join = async () => {
    if (g.alreadyMember) {
      onJoined();
      router.push(groupPageHref(g.slug));
      return;
    }
    setBusy(true);
    const r = await wrap(() => client.memberships.join(code, { idempotencyKey: crypto.randomUUID() }));
    setBusy(false);
    if (!r.ok) {
      setFailed(joinFailureKind(r.error, r.status));
      return;
    }
    recordRecentGroup(r.data.slug);
    await qc.invalidateQueries({ queryKey: qk.orgs() });
    if (!r.data.alreadyMember) toast({ kind: "success", title: `You joined ${g.name}` });
    onJoined();
    if (auto) router.replace(groupPageHref(r.data.slug));
    else router.push(groupPageHref(r.data.slug));
  };
  joinRef.current = join;
  if (auto && busy) return <p role="status" className="py-3 text-center text-[13px] font-semibold text-muted-foreground">Joining {g.name}…</p>;
  return (
    <div className="cv-bump rounded-[22px] bg-card p-[18px] text-center">
      <div className="text-[13px] font-bold text-muted-foreground">{g.alreadyMember ? "You're already in" : "You're invited to join"}</div>
      <div className="mt-1 text-[22px] font-extrabold">{g.name}</div>
      <div className="cv-num text-[13px] font-semibold text-muted-foreground">{joinSub(g.memberCount)}</div>
      <button type="button" disabled={busy} onClick={() => void join()} className="cv-press mt-3.5 h-[52px] w-full rounded-[18px] bg-primary text-[16px] font-extrabold text-primary-foreground disabled:opacity-60">
        {g.alreadyMember ? "Open" : busy ? "Joining…" : "Join"}
      </button>
    </div>
  );
}
