"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeftRight, Plug } from "lucide-react";
import { wrap } from "@/lib/api";
import { mcpOrigin } from "@/lib/app-config";
import { useSession } from "@/lib/session";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "./data";
import { CanvasSwitchRow } from "../canvas/kit";
import { KsButton, KsPushedScreen } from "@/components/ks";
import { shownName } from "./you";
import {
  ALLOWED_TEXT,
  CANCELLED_TEXT,
  CONSENT_TITLE,
  DISCONNECT_HINT,
  EXPIRED_TEXT,
  NEVER_MOVES_MONEY,
  SCOPE_ROWS,
  allowFlow,
  canAllow,
  cancelFlow,
  clientNameOf,
  connectReqFrom,
  defaultSwitches,
  flipScope,
  loadOutcome,
  mcpConnectApi,
  returnsToLine,
  type ConnectOutcome,
  type ConnectRequestInfo,
  type ScopeSwitches,
} from "./assistants";

type View = { kind: "loading" } | { kind: "ready"; info: ConnectRequestInfo } | ConnectOutcome;

/**
 * `/connect?req=<id>` (cookpool-mcp MC-4, the canvas's `McpConsent`): who is
 * asking, the four switches, the never-moves-money note, Cancel · Allow, on the canvas kit since cookpool-canvas CV-17 (You's switch
 * rows, the Main board's buttons). The
 * kitchen frame has already signed the person in (and brought them back
 * here, `req` and all). mcp-worker is reached on its own origin with plain
 * `fetch` (`mcpConnectApi`); identity through the SDK.
 */
export function ConnectScreen() {
  const { client, token, target } = useSession();
  const params = useSearchParams();
  const req = connectReqFrom(params?.get("req"));
  const origin = mcpOrigin(target.name);
  const api = React.useMemo(
    () => (origin ? mcpConnectApi(origin, token, (url, init) => fetch(url, init)) : null),
    [origin, token],
  );
  const [view, setView] = React.useState<View>(() => (req && api ? { kind: "loading" } : { kind: "expired" }));
  const [switches, setSwitches] = React.useState<ScopeSwitches>(defaultSwitches);
  const [busy, setBusy] = React.useState<"allow" | "cancel" | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const profile = useProfile();

  React.useEffect(() => {
    if (!req || !api) return;
    let live = true;
    void api.request(req).then((r) => {
      if (live) setView(loadOutcome(r));
    });
    return () => {
      live = false;
    };
  }, [req, api]);

  if (view.kind === "loading") return <ConnectSkeleton />;
  if (view.kind !== "ready") return <ConnectEnd outcome={view} />;
  const info = view.info;
  const name = clientNameOf(info);
  const you = profile.data ? shownName(profile.data) : null;

  const allow = async () => {
    if (!api || busy || !canAllow(switches)) return;
    setBusy("allow");
    setProblem(null);
    const out = await allowFlow(
      {
        createDelegation: (body) => wrap(() => client.auth.createDelegation(body)),
        revokeDelegation: (id) => wrap(() => client.auth.revokeDelegation(id)),
        complete: api.complete,
        go: (url) => window.location.assign(url),
      },
      info,
      switches,
    );
    if (out.kind === "failed") {
      setBusy(null);
      setProblem(out.message);
      return;
    }
    setView(out);
  };

  const cancel = async () => {
    if (!api || busy) return;
    setBusy("cancel");
    setView(await cancelFlow(api, info.req));
  };

  return (
    <KsPushedScreen noBack>
    <div data-connect="canvas" className="mx-auto flex w-full max-w-[480px] flex-col gap-4 pt-2">
      <TwoIcons />
      <header className="flex flex-col gap-1 text-center">
        <h1 className="font-ks-display text-[24px] font-bold leading-tight text-slate-900 ks-dark:text-white">{CONSENT_TITLE}</h1>
        <div className="text-[13px] font-semibold text-muted-foreground [overflow-wrap:anywhere]">
          {you === null ? <Skeleton className="mx-auto h-4 w-56" /> : <RequestedBy name={name} you={you} />}
        </div>
        <p className="text-[12px] font-semibold text-muted-foreground [overflow-wrap:anywhere]">{returnsToLine(info)}</p>
      </header>

      <div className="rounded-2xl border border-slate-200/80 bg-white px-3.5 py-0.5 ks-dark:border-white/10 ks-dark:bg-[#121821] [&>*+*]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
        {SCOPE_ROWS.map((row) => (
          <CanvasSwitchRow
            key={row.scope}
            label={row.label}
            sub={row.sub}
            checked={switches[row.scope]}
            disabled={busy !== null}
            onChange={() => setSwitches((s) => flipScope(s, row.scope))}
          />
        ))}
      </div>

      <p className="rounded-2xl bg-amber-50 px-4 py-3 text-[13px] font-bold text-amber-700 ks-dark:bg-amber-500/15 ks-dark:text-amber-300">{NEVER_MOVES_MONEY}</p>
      <p className="text-center text-[12px] font-semibold text-muted-foreground">{DISCONNECT_HINT}</p>
      {problem ? (
        <p role="alert" className="text-center text-[13px] font-bold text-destructive">
          {problem}
        </p>
      ) : null}

      <div className="grid grid-cols-[1fr_2fr] gap-2 pt-1">
        <KsButton variant="secondary" className="min-h-12 text-sm" disabled={busy !== null} aria-busy={busy === "cancel" || undefined} onClick={() => void cancel()}>
          Cancel
        </KsButton>
        <KsButton variant="emerald" className="min-h-12 text-sm" disabled={busy !== null || !canAllow(switches)} aria-busy={busy === "allow" || undefined} onClick={() => void allow()}>
          Allow
        </KsButton>
      </div>
    </div>
    </KsPushedScreen>
  );
}

/** `requestedByLine`, with the client's name in bold (plain text, escaped by React). */
function RequestedBy({ name, you }: { name: string; you: string }) {
  return (
    <>
      Requested by <b className="font-extrabold text-foreground">{name}</b> · signed in as {you}
    </>
  );
}

/** The assistant (a plug: no vendor's mark) and Cookpool. */
function TwoIcons() {
  return (
    <div aria-hidden className="flex items-center justify-center gap-3.5">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-slate-200/80 bg-white text-slate-700 ks-dark:border-white/10 ks-dark:bg-[#121821] ks-dark:text-slate-200">
        <Plug className="h-7 w-7" strokeWidth={2} />
      </span>
      <ArrowLeftRight className="h-5 w-5 text-muted-foreground" strokeWidth={2} />
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-600 font-ks-display text-2xl font-extrabold text-white">C</span>
    </div>
  );
}

/** Cancelled, expired, failed to load, or on its way back to the assistant. */
function ConnectEnd({ outcome }: { outcome: ConnectOutcome }) {
  const text =
    outcome.kind === "cancelled" ? CANCELLED_TEXT : outcome.kind === "expired" ? EXPIRED_TEXT : outcome.kind === "allowed" ? ALLOWED_TEXT : outcome.message;
  return (
    <KsPushedScreen noBack>
      <div className="mx-auto flex w-full max-w-[480px] flex-col items-center gap-4 pt-10 text-center">
        <TwoIcons />
        <p role="status" className="font-ks-display text-[18px] font-bold [overflow-wrap:anywhere]">
          {text}
        </p>
      </div>
    </KsPushedScreen>
  );
}

function ConnectSkeleton() {
  return (
    <KsPushedScreen noBack>
      <div aria-hidden className="mx-auto flex w-full max-w-[480px] flex-col gap-4 pt-2">
        <Skeleton className="mx-auto h-14 w-40 rounded-2xl" />
        <Skeleton className="mx-auto h-7 w-72" />
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-[58px] w-full rounded-2xl" />
      </div>
    </KsPushedScreen>
  );
}
