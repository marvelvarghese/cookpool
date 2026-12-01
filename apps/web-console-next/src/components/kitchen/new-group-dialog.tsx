"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { PublicOrganization } from "@saas/contracts/membership";
import {
  DEFAULT_KITCHEN_CURRENCY,
  DEFAULT_WASTE_POLICY,
  type ImportableSplitecoGroup,
  type WastePolicy,
} from "@saas/contracts/kitchen";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { qk, useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SkeletonRow } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GROUP_CURRENCIES, GROUP_NAME_MAX, WASTE_RULES, validateGroupName } from "./groups";
import { CLOSE_44, K_BUTTON, K_BUTTON_QUIET, K_INPUT, K_ROWS } from "./kit";
import { Segmented } from "./ledger-ui";
import { useKitchenRouter } from "./transition-ui";

type Mode = "import" | "create";
const MODES = [
  { id: "import", label: "Import from SplitEco" },
  { id: "create", label: "Create new" },
] as const;

/** The SplitEco groups Import can link, under their own cache key. */
const IMPORTABLE_KEY = ["kitchen", "splitecoGroups"] as const;

/**
 * Start a kitchen (CP-5; SX-4): a kitchen is a SplitEco group. Import one of
 * your SplitEco groups that is not a kitchen yet — its people and their roles
 * come with it — or Create new, which makes a plain group in SplitEco with you
 * as its admin. Either way the currency and waste rule are then saved as the
 * kitchen's settings and the kitchen opens. If the settings save fails the
 * kitchen still exists: the person is told, and can set the rules later.
 */
export function NewGroupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useKitchenRouter();
  const qc = useQueryClient();
  const { client } = useSession();
  const { toast } = useToast();
  const [mode, setMode] = React.useState<Mode>("import");
  const [picked, setPicked] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [currency, setCurrency] = React.useState(DEFAULT_KITCHEN_CURRENCY);
  const [waste, setWaste] = React.useState<WastePolicy>(DEFAULT_WASTE_POLICY);
  const [showErrors, setShowErrors] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const importable = useApiQuery<ImportableSplitecoGroup[]>(
    IMPORTABLE_KEY,
    () => wrap(async () => (await client.kitchen.importableSplitecoGroups()).groups),
    { enabled: open },
  );

  const reset = () => {
    setMode("import");
    setPicked(null);
    setName("");
    setCurrency(DEFAULT_KITCHEN_CURRENCY);
    setWaste(DEFAULT_WASTE_POLICY);
    setShowErrors(false);
    setServerError(null);
  };

  const nameError = validateGroupName(name);

  const close = () => {
    if (busy) return;
    reset();
    onOpenChange(false);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setServerError(null);
    if (mode === "create" && nameError) return;
    if (mode === "import" && !picked) return;
    setBusy(true);

    const started = await wrap(() =>
      client.kitchen.startKitchen(mode === "create" ? { name: name.trim() } : { splitecoGroupId: picked! }, {
        idempotencyKey: crypto.randomUUID(),
      }),
    );
    if (!started.ok) {
      setBusy(false);
      setServerError(
        started.error.reason === "already_a_kitchen" ? "That SplitEco group is already a kitchen." : started.error.message,
      );
      void qc.invalidateQueries({ queryKey: IMPORTABLE_KEY });
      return;
    }
    const kitchen = started.data.kitchen;
    const org: PublicOrganization = { id: kitchen.id, name: kitchen.name, slug: kitchen.slug, createdAt: kitchen.createdAt };

    // Show the new kitchen at once (its page resolves the slug from this list),
    // then refetch the real list in the background.
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => (old ? [...old, org] : [org]));
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: IMPORTABLE_KEY });

    const settings = await wrap(() =>
      client.kitchen.updateSettings(org.id, { currency, wastePolicy: waste }, { idempotencyKey: crypto.randomUUID() }),
    );
    if (settings.ok) {
      qc.setQueryData(qk.kitchenSettings(org.id), settings.data);
      toast({
        kind: "success",
        title: `${org.name} is ready`,
        description: mode === "create" ? "Add people in its settings, or in SplitEco." : undefined,
      });
    } else {
      toast({
        kind: "warning",
        title: `${org.name} started, but its rules weren't saved`,
        description: "Set the currency and waste rule in its settings.",
      });
    }

    recordRecentGroup(org.slug);
    setBusy(false);
    reset();
    onOpenChange(false);
    router.push(`/groups/${org.slug}`);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
    >
      <DialogContent className={cn("max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[22px] sm:max-w-md", CLOSE_44)}>
        <DialogHeader>
          <DialogTitle className="text-xl font-medium">Start a kitchen</DialogTitle>
          <DialogDescription className="text-[15px] font-normal text-muted-foreground">
            A kitchen is a SplitEco group: its people come from there.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <Segmented label="How to start" value={mode} options={MODES} onChange={(m) => { setMode(m); setServerError(null); }} />

          {mode === "import" ? (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Your SplitEco groups</legend>
              {importable.loading ? (
                <div className={K_ROWS} aria-hidden>
                  <SkeletonRow />
                  <SkeletonRow />
                </div>
              ) : importable.error ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">Couldn&apos;t load your SplitEco groups.</p>
                  <Button type="button" variant="ghost" className={K_BUTTON_QUIET} onClick={importable.reload}>
                    Try again
                  </Button>
                </div>
              ) : (importable.data ?? []).length === 0 ? (
                <p className="rounded-xl bg-muted p-3 text-[15px] font-normal text-muted-foreground">
                  Every SplitEco group you&apos;re in is a kitchen already. Create a new one instead.
                </p>
              ) : (
                <div className={K_ROWS}>
                  {(importable.data ?? []).map((g) => (
                    <label
                      key={g.id}
                      className={cn(
                        "flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2.5 transition-colors",
                        picked === g.id ? "bg-cp-accent-tint" : "hover:bg-accent/60",
                      )}
                    >
                      <input
                        type="radio"
                        name="import-group"
                        value={g.id}
                        checked={picked === g.id}
                        onChange={() => setPicked(g.id)}
                        className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium">{g.name}</span>
                        <span className="block text-[13px] font-normal text-muted-foreground">
                          {g.memberCount} {g.memberCount === 1 ? "person" : "people"}
                          {g.admin ? " · you're an admin" : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {showErrors && !picked && (importable.data ?? []).length > 0 ? (
                <p className="text-sm font-medium text-destructive">Pick a group</p>
              ) : null}
            </fieldset>
          ) : (
          <div className="space-y-2">
            <Label htmlFor="new-group-name">Name</Label>
            <Input
              id="new-group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Flat 4B"
              maxLength={GROUP_NAME_MAX}
              autoComplete="off"
              aria-invalid={showErrors && !!nameError}
              aria-describedby={showErrors && nameError ? "new-group-name-error" : undefined}
              className={K_INPUT}
            />
            {showErrors && nameError ? (
              <p id="new-group-name-error" className="text-sm font-medium text-destructive">
                {nameError}
              </p>
            ) : null}
          </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="new-group-currency">Currency</Label>
            <select
              id="new-group-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              aria-describedby="new-group-currency-hint"
              className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[15px]"
            >
              {GROUP_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <p id="new-group-currency-hint" className="sr-only">
              Every amount in the group uses it. It can&apos;t be changed later.
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">When food goes to waste</legend>
            <div className={K_ROWS}>
            {WASTE_RULES.map((rule) => (
              <label
                key={rule.id}
                className={cn(
                  "flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2.5 transition-colors",
                  waste === rule.id ? "bg-cp-accent-tint" : "hover:bg-accent/60",
                )}
              >
                <input
                  type="radio"
                  name="new-group-waste"
                  value={rule.id}
                  checked={waste === rule.id}
                  onChange={() => setWaste(rule.id)}
                  className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
                />
                <span>
                  <span className="block text-[15px] font-medium">{rule.label}</span>
                  <span className="block text-[13px] font-normal text-muted-foreground">{rule.hint}</span>
                </span>
              </label>
            ))}
            </div>
          </fieldset>

          {serverError ? (
            <p role="alert" className="rounded-xl bg-cp-expired-tint p-3 text-sm font-medium text-cp-expired">
              {serverError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" className={K_BUTTON} disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" className={K_BUTTON} loading={busy}>
              {mode === "create" ? "Create kitchen" : "Import"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
