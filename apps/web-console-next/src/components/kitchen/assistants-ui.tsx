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
      <section aria-label={CONNECTOR_LABEL} className="rounded-[20px] bg-card px-4 py-3.5">
        <h3 className="text-[12px] font-extrabold uppercase text-muted-foreground">{CONNECTOR_LABEL}</h3>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="min-w-0 flex-1 select-all truncate font-mono text-[13px] font-bold" title={url ?? undefined}>
            {url ?? NO_CONNECTOR}
          </span>
          <button
            type="button"
            disabled={!url}
            onClick={() => void copy()}
            aria-label={copied ? "Copied" : "Copy the connector URL"}
            className="cv-press h-9 shrink-0 rounded-xl bg-background px-3 text-[13px] font-extrabold disabled:opacity-50"
          >
            {copied ? "Copied ✓" : "Copy"}
          </button>
        </div>
        <p className="mt-2 text-[12px] font-semibold text-muted-foreground">{ASSISTANTS_LEAD}</p>
        <div role="tablist" aria-label="Your assistant" className="mt-3 flex gap-[3px] rounded-[13px] bg-[hsl(var(--cp-line))] p-1">
          {ASSISTANT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`assistant-tab-${t.id}`}
              aria-selected={t.id === shown.id}
              aria-controls="assistant-steps"
              onClick={() => setTab(t.id)}
              className={cn("h-9 flex-1 rounded-[10px] text-[13px] font-extrabold", t.id === shown.id ? "bg-card text-foreground" : "text-muted-foreground")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div id="assistant-steps" role="tabpanel" aria-labelledby={`assistant-tab-${shown.id}`} className="mt-2.5 flex flex-col gap-1.5">
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px] font-semibold">
            {shown.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {shown.note ? <p className="text-[12px] font-semibold text-[hsl(var(--cp-soon))]">{shown.note}</p> : null}
        </div>
      </section>

      <section aria-label={list.loading ? "Connected" : connectedLabel(rows.length)} className="rounded-[20px] bg-card px-3 py-1">
        {list.loading ? (
          <Skeleton className="my-2 h-11 w-full rounded-xl" />
        ) : list.error && !list.data ? (
          <div className="flex items-center justify-between gap-3 py-3">
            <p className="text-[13px] font-semibold text-muted-foreground">Couldn&apos;t load your assistants.</p>
            <button type="button" onClick={list.reload} className="cv-press h-9 rounded-xl bg-background px-3 text-[13px] font-extrabold">
              Try again
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-[18px] text-center text-[13px] font-semibold text-muted-foreground">No assistants connected</div>
        ) : (
          <ul className="[&>li+li]:shadow-[inset_0_1px_0_hsl(var(--cp-line))]">
            {rows.map((row) => (
              <li key={row.id} className="flex h-[60px] items-center gap-3">
                <span aria-hidden className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--cp-accent-tint))] text-[15px] font-extrabold text-primary">
                  {row.name.charAt(0).toUpperCase()}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-extrabold">{row.name}</span>
                  <span className="truncate text-[12px] font-semibold text-muted-foreground">{row.sub}</span>
                </span>
                <button
                  type="button"
                  disabled={dropping !== null}
                  aria-busy={dropping === row.id || undefined}
                  onClick={() => void disconnect(row.id, row.name)}
                  aria-label={`Disconnect ${row.name}`}
                  className="cv-press h-9 shrink-0 rounded-xl bg-[hsl(var(--cp-owe-tint))] px-3 text-[13px] font-extrabold text-[hsl(var(--cp-owe))] disabled:opacity-60"
                >
                  Disconnect
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="What it can do" className="flex flex-col gap-1.5 rounded-[18px] bg-[hsl(var(--cp-herb-tint))] px-4 py-3.5 text-[13px] font-semibold">
        {CAN_DO.map((s) => (
          <span key={s}>✓ {s}</span>
        ))}
        {CANT_DO.map((s) => (
          <span key={s} className="text-muted-foreground">✕ {s}</span>
        ))}
      </section>
    </div>
  );
}
