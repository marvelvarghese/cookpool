"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { DelegationsListResponse } from "@saas/sdk";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { mcpOrigin, mcpPublicUrl } from "@/lib/app-config";
import { qk, useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { useToast } from "@/components/ui/toast";
import { Skeleton } from "@/components/ui/skeleton";
import { copyLink } from "./recipe-share";
import { KS_SURFACE, ksButtonClass } from "@/components/ks";
import {
  ASSISTANTS_LEAD,
  ASSISTANT_TABS,
  CANT_DO,
  CAN_DO,
  CONNECTOR_LABEL,
  NO_CONNECTOR,
  assistantTab,
  connectedLabel,
  connectedRows,
  disconnectFlow,
  disconnectedToast,
  mcpConnectApi,
  withoutDelegation,
  type AssistantTabId,
} from "./assistants";

/** How many assistants are connected, for You's row ("2 connected", "None"). */
export function useAssistantsValue(): string | null {
  const { client } = useSession();
  const list = useApiQuery(qk.assistantDelegations(), () => wrap(() => client.auth.delegations()));
  const [now] = React.useState(() => new Date());
  if (!list.data) return null;
  const n = connectedRows(list.data.delegations, now).length;
  return n ? `${n} connected` : "None";
}

/**
 * You's Assistants sheet (cookpool-mcp MC-4, drawn as the Main board's
 * Assistants sheet by cookpool-canvas CV-13): the connector link for this
 * environment with Copy and its line; Gemini · Claude · ChatGPT with three
 * short steps each; the assistants connected now, each with Disconnect (no
 * Undo: a revoked token can't come back); what an assistant can and can't do.
 */
export function AssistantsBody() {
  const { client, token, target } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const url = mcpPublicUrl(target.name);
  const origin = mcpOrigin(target.name);
  const [tab, setTab] = React.useState<AssistantTabId>("gemini");
  const [copied, setCopied] = React.useState(false);
  const [dropping, setDropping] = React.useState<string | null>(null);
  const [now] = React.useState(() => new Date());
  const list = useApiQuery(qk.assistantDelegations(), () => wrap(() => client.auth.delegations()));
  const rows = React.useMemo(() => connectedRows(list.data?.delegations, now), [list.data, now]);
  const shown = assistantTab(tab);

  const copy = async () => {
    if (!url) return;
    if (await copyLink(url, typeof navigator !== "undefined" ? navigator.clipboard : null)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast({ kind: "warning", title: "Couldn't copy · tap the URL to select it" });
    }
  };

  const disconnect = async (id: string, name: string) => {
    if (dropping) return;
    setDropping(id);
    const api = origin ? mcpConnectApi(origin, token, (u, init) => fetch(u, init)) : null;
    const out = await disconnectFlow(
      { revokeDelegation: (d) => wrap(() => client.auth.revokeDelegation(d)), mcpDisconnect: api ? (d) => api.disconnect(d) : null },
      id,
    );
    setDropping(null);
    if (!out.ok) {
      toast({ kind: "error", title: out.message });
      return;
    }
    qc.setQueryData<DelegationsListResponse>(qk.assistantDelegations(), (old) =>
      old ? { ...old, delegations: withoutDelegation(old.delegations, id) } : old,
    );
    toast({ kind: "success", ...disconnectedToast(name) });
  };

  return (
    <div className="flex flex-col gap-3">
      <section aria-label={CONNECTOR_LABEL} className={cn("rounded-2xl px-4 py-3.5", KS_SURFACE)}>
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400">{CONNECTOR_LABEL}</h3>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="min-w-0 flex-1 select-all truncate font-mono text-[13px] font-bold text-slate-900 ks-dark:text-white" title={url ?? undefined}>
            {url ?? NO_CONNECTOR}
          </span>
          <button
            type="button"
            disabled={!url}
            onClick={() => void copy()}
            aria-label={copied ? "Copied" : "Copy the connector URL"}
            className={ksButtonClass("secondary", "h-9 shrink-0")}
          >
            {copied ? "Copied ✓" : "Copy"}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500 ks-dark:text-slate-400">{ASSISTANTS_LEAD}</p>
        <div role="tablist" aria-label="Your assistant" className="mt-3 flex gap-1.5 rounded-xl bg-slate-100 p-1 ks-dark:bg-white/10">
          {ASSISTANT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`assistant-tab-${t.id}`}
              aria-selected={t.id === shown.id}
              aria-controls="assistant-steps"
              onClick={() => setTab(t.id)}
              className={cn("pressable h-9 flex-1 rounded-lg text-xs font-bold", t.id === shown.id ? "bg-white text-slate-900 shadow-sm ks-dark:bg-white/15 ks-dark:text-white" : "text-slate-500 ks-dark:text-slate-400")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div id="assistant-steps" role="tabpanel" aria-labelledby={`assistant-tab-${shown.id}`} className="mt-2.5 flex flex-col gap-1.5">
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px] font-semibold text-slate-700 ks-dark:text-slate-200">
            {shown.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {shown.note ? <p className="text-xs font-semibold text-amber-600 ks-dark:text-amber-400">{shown.note}</p> : null}
        </div>
      </section>

      <section aria-label={list.loading ? "Connected" : connectedLabel(rows.length)} className={cn("rounded-2xl px-3 py-1", KS_SURFACE)}>
        {list.loading ? (
          <Skeleton className="my-2 h-11 w-full rounded-xl" />
        ) : list.error && !list.data ? (
          <div className="flex items-center justify-between gap-3 py-3">
            <p className="text-xs text-slate-500 ks-dark:text-slate-400">Couldn&apos;t load your assistants.</p>
            <button type="button" onClick={list.reload} className={ksButtonClass("secondary", "h-9")}>
              Try again
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-[18px] text-center text-xs text-slate-500 ks-dark:text-slate-400">No assistants connected</div>
        ) : (
          <ul className="divide-y divide-slate-100 ks-dark:divide-white/10">
            {rows.map((row) => (
              <li key={row.id} className="flex h-[60px] items-center gap-3">
                <span aria-hidden className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[15px] font-bold text-emerald-600 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400">
                  {row.name.charAt(0).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold text-slate-900 ks-dark:text-white">{row.name}</span>
                  <span className="truncate text-xs text-slate-500 ks-dark:text-slate-400">{row.sub}</span>
                </span>
                <button
                  type="button"
                  disabled={dropping !== null}
                  aria-busy={dropping === row.id || undefined}
                  onClick={() => void disconnect(row.id, row.name)}
                  aria-label={`Disconnect ${row.name}`}
                  className={ksButtonClass("danger", "h-9 shrink-0")}
                >
                  Disconnect
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="What it can do" className="flex flex-col gap-1.5 rounded-2xl bg-emerald-50 px-4 py-3.5 text-[13px] font-semibold text-emerald-800 ks-dark:bg-emerald-500/10 ks-dark:text-emerald-300">
        {CAN_DO.map((s) => (
          <span key={s}>✓ {s}</span>
        ))}
        {CANT_DO.map((s) => (
          <span key={s} className="text-slate-500 ks-dark:text-slate-400">✕ {s}</span>
        ))}
      </section>
    </div>
  );
}
