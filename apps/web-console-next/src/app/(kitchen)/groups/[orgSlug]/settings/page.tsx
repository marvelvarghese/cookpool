"use client";

import * as React from "react";
import Link from "@/components/kitchen/link";
import { useQueryClient } from "@tanstack/react-query";
import { DoorOpen, MoreVertical, UserMinus, UserPlus } from "lucide-react";
import type { PublicOrganization } from "@saas/contracts/membership";
import type {
  KitchenMember,
  KitchenSettings,
  UpdateKitchenSettingsRequest,
  WastePolicy,
} from "@saas/contracts/kitchen";
import { usePathParam } from "@/lib/page-param";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useApiQuery, qk } from "@/lib/query";
import { forgetRecentGroup, recordRecentGroup } from "@/lib/recent-groups";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton, SkeletonRow } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useGroups, useProfile } from "@/components/kitchen/data";
import { GROUP_CURRENCIES, WASTE_RULES, roleFromKitchen, wasteRuleLabel, type GroupRole } from "@/components/kitchen/groups";
import { roleWords } from "@/components/kitchen/group-page";
import { KCard, K_BUTTON, K_BUTTON_QUIET, K_SECTION } from "@/components/kitchen/kit";
import { BackButton } from "@/components/kitchen/back-ui";
import { useGroupRole } from "@/components/kitchen/ledger-data";
import { Face } from "@/components/kitchen/faces-ui";
import { Segmented } from "@/components/kitchen/ledger-ui";
import { memberLabel, type MemberNames } from "@/components/kitchen/members";
import { useMemberNames } from "@/components/kitchen/people-data";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";

/**
 * A kitchen's settings (SM-11; SX-4): everything that is not everyday, off the
 * kitchen's page and behind its one Settings entry — its name and Add people
 * (admins), what happens to food that goes off and the currency (admins change
 * them; Save appears once something changed), who is in it, and Leave.
 *
 * A kitchen is a SplitEco group (SX-4): its people and their roles are the
 * group's. Adding or removing someone here changes the SplitEco group; who is
 * an admin is set in SplitEco. There is no join link or owner any more.
 */
export default function GroupSettingsPage() {
  const slug = usePathParam("/groups/:orgSlug/settings", "orgSlug");
  const groups = useGroups();
  const group = groups.data?.find((g) => g.slug === slug) ?? null;
  const foundSlug = group?.slug ?? null;
  // Set once the person leaves, so the page does not flash "not in this
  // group" while the router moves to /groups.
  const [left, setLeft] = React.useState(false);
  React.useEffect(() => {
    if (foundSlug) recordRecentGroup(foundSlug);
  }, [foundSlug]);

  if (left || groups.loading || (!group && groups.fetching)) return <SettingsSkeleton />;
  if (groups.error) {
    return (
      <KCard className="flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-sm text-muted-foreground">Couldn&apos;t load this group.</p>
        <Button variant="ghost" className={K_BUTTON_QUIET} onClick={groups.reload}>
          Try again
        </Button>
      </KCard>
    );
  }
  if (!group) return <NotInGroup />;
  return <SettingsView group={group} onLeft={() => setLeft(true)} />;
}

function SettingsView({ group, onLeft }: { group: PublicOrganization; onLeft: () => void }) {
  const profile = useProfile();
  const myId = profile.data?.id ?? null;
  const { members, role, roleKnown, manager } = useGroupRole(group.id, myId);
  const names = useMemberNames(members.data);

  return (
    <div className="space-y-4">
      <header className="flex min-h-11 items-center gap-1">
        <BackButton />
        <h1 className="min-w-0 flex-1 truncate text-[26px] font-medium leading-tight tracking-[-0.02em]">Settings</h1>
      </header>

      <div className="grid gap-4 min-[900px]:grid-cols-2 min-[900px]:items-start">
        <div className="min-w-0 space-y-4">
          {manager ? <NameCard group={group} /> : null}
          {manager ? <AddPeopleCard group={group} /> : null}
          <RulesCard group={group} manager={manager} roleKnown={roleKnown} />
        </div>
        <div className="min-w-0 space-y-4">
          <MembersCard
            group={group}
            members={members.data}
            loading={members.loading}
            error={members.error}
            reload={members.reload}
            myId={myId}
            myRole={role}
            names={names}
          />
          <LeaveCard group={group} onLeft={onLeft} myId={myId} />
        </div>
      </div>
    </div>
  );
}

const CARD_TITLE = K_SECTION;

// ── Name and people (SX-4: written through to SplitEco) ──────────

/** The kitchen's name, for admins: Rename appears once it changes; the SplitEco group is renamed too. */
function NameCard({ group }: { group: PublicOrganization }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = React.useState(group.name);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setName(group.name), [group.name]);
  const next = name.trim().replace(/\s+/g, " ");
  const dirty = next !== "" && next !== group.name && next.length <= 60;
  const save = async () => {
    if (!dirty || busy) return;
    setBusy(true);
    const r = await wrap(() => client.kitchen.renameKitchen(group.id, { name: next }));
    setBusy(false);
    if (!r.ok) {
      toast({ kind: "error", title: "Couldn't rename the group", description: r.error.message });
      return;
    }
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    toast({ kind: "success", title: `Renamed to ${r.data.kitchen.name}` });
  };
  return (
    <KCard className="p-4">
      <Label htmlFor="group-name" className={CARD_TITLE}>
        Group name
      </Label>
      <div className="mt-2 flex items-center gap-2">
        <input
          id="group-name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          className="h-12 min-w-0 flex-1 rounded-xl bg-muted px-3.5 text-base font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {dirty ? (
          <Button type="button" className={K_BUTTON} disabled={busy} onClick={() => void save()}>
            Rename
          </Button>
        ) : null}
      </div>
    </KCard>
  );
}

/** Remove from the kitchen: they leave its SplitEco group too. */
function RemoveDialog({ group, target, name, onClose }: { group: PublicOrganization; target: KitchenMember | null; name: string; onClose: () => void }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const remove = async () => {
    if (!target) return;
    const r = await wrap(() => client.kitchen.removeKitchenMember(group.id, target.subjectId));
    if (r.ok) qc.setQueryData(qk.kitchenMembers(group.id), r.data.members);
    for (const key of [qk.kitchenMembers(group.id), qk.kitchenMe()]) void qc.invalidateQueries({ queryKey: key });
    if (!r.ok) {
      toast({ kind: "error", title: `Couldn't remove ${name}`, description: r.error.message });
      return;
    }
    toast({ kind: "success", title: `${name} was removed` });
  };
  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => (open ? null : onClose())}
      title={`Remove ${name} from ${group.name}?`}
      description="They're taken out of the SplitEco group too."
      confirmLabel="Remove"
      destructive
      onConfirm={remove}
    />
  );
}

/**
 * Add people (admins, SX-4): by name and email. They are added to the
 * kitchen's SplitEco group, and show here once they use Cookpool.
 */
function AddPeopleCard({ group }: { group: PublicOrganization }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const ready = name.trim() !== "" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const r = await wrap(() => client.kitchen.addKitchenMember(group.id, { displayName: name.trim(), email: email.trim() }));
    setBusy(false);
    if (!r.ok) {
      toast({ kind: "error", title: `Couldn't add ${name.trim()}`, description: r.error.message });
      return;
    }
    qc.setQueryData(qk.kitchenMembers(group.id), r.data.members);
    void qc.invalidateQueries({ queryKey: qk.kitchenMe() });
    toast({ kind: "success", title: `${name.trim()} was added`, description: "They're in the SplitEco group, and here once they use Cookpool." });
    setName("");
    setEmail("");
  };
  return (
    <KCard className="p-4">
      <h2 className={CARD_TITLE}>Add people</h2>
      <form onSubmit={(e) => void add(e)} className="mt-2 space-y-2">
        <Label htmlFor="add-name" className="sr-only">
          Name
        </Label>
        <input
          id="add-name"
          value={name}
          maxLength={100}
          placeholder="Name"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          className={ADD_INPUT}
        />
        <Label htmlFor="add-email" className="sr-only">
          Email
        </Label>
        <input
          id="add-email"
          type="email"
          value={email}
          maxLength={254}
          placeholder="Email"
          autoComplete="off"
          onChange={(e) => setEmail(e.target.value)}
          className={ADD_INPUT}
        />
        <Button type="submit" className={cn(K_BUTTON, "w-full")} disabled={!ready || busy}>
          <UserPlus aria-hidden />
          Add
        </Button>
      </form>
    </KCard>
  );
}

const ADD_INPUT =
  "h-12 w-full rounded-xl bg-muted px-3.5 text-base font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

// ── Rules ──────────────────────────────────────────────────────────

/** What happens to food that goes off, and the currency: owners and admins change them. */
function RulesCard({ group, manager, roleKnown }: { group: PublicOrganization; manager: boolean; roleKnown: boolean }) {
  const { client } = useSession();
  const settings = useApiQuery(qk.kitchenSettings(group.id), () => wrap(() => client.kitchen.getSettings(group.id)));

  return (
    <KCard className="p-4">
      {settings.loading || !roleKnown ? (
        <div className="space-y-2" aria-hidden>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ) : settings.error || !settings.data ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load the rules.</p>
          <Button variant="ghost" className={K_BUTTON_QUIET} onClick={settings.reload}>
            Try again
          </Button>
        </div>
      ) : manager ? (
        <RulesForm group={group} settings={settings.data} reload={settings.reload} />
      ) : (
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <dt className={CARD_TITLE}>Food that goes off</dt>
            <dd className="text-[15px] text-muted-foreground">{wasteRuleLabel(settings.data.wastePolicy)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className={CARD_TITLE}>Currency</dt>
            <dd className="text-[15px] text-muted-foreground">{settings.data.currency}</dd>
          </div>
        </dl>
      )}
    </KCard>
  );
}

function RulesForm({
  group,
  settings,
  reload,
}: {
  group: PublicOrganization;
  settings: KitchenSettings;
  reload: () => void;
}) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [waste, setWaste] = React.useState<WastePolicy>(settings.wastePolicy);
  const [currency, setCurrency] = React.useState(settings.currency);
  const [busy, setBusy] = React.useState(false);

  // Follow the server after a save or refetch.
  React.useEffect(() => {
    setWaste(settings.wastePolicy);
    setCurrency(settings.currency);
  }, [settings.wastePolicy, settings.currency]);

  // The currency is fixed once the group has saved its settings.
  const currencyLocked = settings.updatedAt !== null;
  const dirty = waste !== settings.wastePolicy || (!currencyLocked && currency !== settings.currency);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    const body: UpdateKitchenSettingsRequest = { wastePolicy: waste };
    if (!currencyLocked) body.currency = currency;
    setBusy(true);
    const r = await wrap(() => client.kitchen.updateSettings(group.id, body, { idempotencyKey: crypto.randomUUID() }));
    setBusy(false);
    if (!r.ok) {
      if (r.error.reason === "currency_locked") {
        toast({ kind: "warning", title: "The currency is already set" });
        reload();
        return;
      }
      toast({ kind: "error", title: "Couldn't save", description: r.error.message });
      return;
    }
    qc.setQueryData(qk.kitchenSettings(group.id), r.data);
    toast({ kind: "success", title: "Saved" });
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-2">
        <h2 id={`waste-${group.id}`} className={CARD_TITLE}>
          Food that goes off
        </h2>
        <Segmented
          label="Food that goes off"
          value={waste}
          options={WASTE_RULES.map((r) => ({ id: r.id, label: r.label }))}
          onChange={setWaste}
        />
      </div>

      {currencyLocked ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className={CARD_TITLE}>Currency</h2>
          <p className="text-[15px] text-muted-foreground">{settings.currency}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={`currency-${group.id}`} className={CARD_TITLE}>
            Currency
          </Label>
          <select
            id={`currency-${group.id}`}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-describedby={`currency-${group.id}-hint`}
            className="h-11 w-full rounded-xl border border-input bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[15px]"
          >
            {GROUP_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          {/* The one hint here: saving fixes it. */}
          <p id={`currency-${group.id}-hint`} className="text-xs text-muted-foreground">
            Fixed once saved
          </p>
        </div>
      )}

      {dirty ? (
        <Button type="submit" className={cn(K_BUTTON, "w-full")} loading={busy}>
          Save
        </Button>
      ) : null}
    </form>
  );
}

// ── Members ────────────────────────────────────────────────────────

function MembersCard({
  group,
  members,
  loading,
  error,
  reload,
  myId,
  myRole,
  names,
}: {
  group: PublicOrganization;
  members: KitchenMember[] | null;
  loading: boolean;
  error: { message: string } | null;
  reload: () => void;
  myId: string | null;
  myRole: GroupRole | null;
  names: MemberNames;
}) {
  const [removing, setRemoving] = React.useState<KitchenMember | null>(null);
  const sorted = React.useMemo(() => {
    if (!members) return [];
    // You first, then in the order people joined (the API's order).
    return [...members].sort((a, b) => (a.subjectId === myId ? -1 : b.subjectId === myId ? 1 : 0));
  }, [members, myId]);

  return (
    <KCard className="scroll-mt-6 p-4" id="group-members">
      <h2 className={CARD_TITLE}>
        People
        {members ? <span className="font-medium text-muted-foreground"> · {members.length}</span> : null}
      </h2>
      {loading ? (
        <div aria-hidden>
          <SkeletonRow />
          <SkeletonRow />
        </div>
      ) : error || !members ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load who&apos;s in it.</p>
          <Button variant="ghost" className={K_BUTTON_QUIET} onClick={reload}>
            Try again
          </Button>
        </div>
      ) : (
        <ul className="mt-1 divide-y divide-cp-line">
          {sorted.map((m) => {
            const role = roleFromKitchen(m.role);
            const words = roleWords(role);
            const label = memberLabel(m.subjectId, myId, names);
            const you = m.subjectId === myId;
            // SX-4: admins remove anyone else (from the SplitEco group too); who is an admin is set in SplitEco.
            const canRemove = !you && (myRole === "owner" || myRole === "admin");
            const who = (
              <>
                <Face subjectId={m.subjectId} meId={myId} names={names} className="h-9 w-9 text-xs" />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{label}</span>
              </>
            );
            return (
              <li key={m.subjectId} className="flex min-h-[52px] items-center gap-2 py-1">
                {you ? (
                  <div className="flex min-w-0 flex-1 items-center gap-3">{who}</div>
                ) : (
                  <Link
                    href={`/people/${encodeURIComponent(m.subjectId)}`}
                    className="-ml-2 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {who}
                  </Link>
                )}
                {words ? <span className="shrink-0 text-[13px] font-medium text-muted-foreground">{words}</span> : null}
                {canRemove ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`More for ${label}`}
                      className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <MoreVertical className="h-5 w-5" aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-48 rounded-xl p-1.5">
                      {canRemove ? (
                        <DropdownMenuItem onSelect={() => setRemoving(m)} className="min-h-11 rounded-lg px-3 text-[15px] text-cp-owe">
                          <UserMinus className="h-4 w-4" aria-hidden />
                          Remove from kitchen
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : myRole === "owner" || myRole === "admin" ? (
                  // Keeps the role words in one column beside rows that have a menu.
                  <span aria-hidden className="-mr-2 w-11 shrink-0" />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <RemoveDialog group={group} target={removing} name={removing ? memberLabel(removing.subjectId, myId, names) : ""} onClose={() => setRemoving(null)} />
    </KCard>
  );
}

// ── Leave ──────────────────────────────────────────────────────────

/**
 * Leaving is the one place a confirm stays (it can't be undone). It takes you
 * out of the kitchen's SplitEco group (SX-4), which SplitEco may refuse — for
 * one, while you still have a balance there; its reason is shown.
 */
function LeaveCard({ group, onLeft, myId }: { group: PublicOrganization; onLeft: () => void; myId: string | null }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const router = useKitchenRouter();
  const { toast } = useToast();
  const [confirm, setConfirm] = React.useState(false);
  const [refused, setRefused] = React.useState<string | null>(null);

  const leave = async () => {
    if (!myId) return;
    setRefused(null);
    const r = await wrap(() => client.kitchen.removeKitchenMember(group.id, myId));
    if (!r.ok) {
      if (r.status === 409) {
        setRefused(r.error.message);
        return;
      }
      toast({ kind: "error", title: "Couldn't leave the kitchen", description: r.error.message });
      return;
    }
    onLeft();
    toast({ kind: "success", title: `You left ${group.name}` });
    router.replace("/groups");
    forgetRecentGroup(group.slug);
    qc.setQueryData<PublicOrganization[]>(qk.orgs(), (old) => old?.filter((g) => g.id !== group.id));
    for (const key of [qk.kitchenMembers(group.id), qk.kitchenSettings(group.id), qk.kitchenLedger(group.id)]) {
      qc.removeQueries({ queryKey: key });
    }
    void qc.invalidateQueries({ queryKey: qk.orgs() });
    void qc.invalidateQueries({ queryKey: qk.kitchenMe() });
  };

  return (
    <div className="space-y-2">
      {refused ? (
        <div role="alert" className="rounded-xl bg-cp-soon-tint p-3 text-sm font-medium text-cp-soon">
          <p>SplitEco said: {refused}</p>
        </div>
      ) : null}
      <Button
        variant="ghost"
        className={cn(K_BUTTON, "w-full border-0 bg-cp-expired-tint text-cp-expired hover:bg-cp-expired-tint/80 hover:text-cp-expired")}
        onClick={() => setConfirm(true)}
        disabled={!myId}
      >
        <DoorOpen aria-hidden />
        Leave {group.name}
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Leave ${group.name}?`}
        description="You leave its SplitEco group too."
        confirmLabel="Leave kitchen"
        onConfirm={leave}
      />
    </div>
  );
}

// ── States ─────────────────────────────────────────────────────────

function NotInGroup() {
  return (
    <KCard className="flex flex-col items-center px-6 py-10 text-center">
      <h1 className="text-lg font-medium tracking-tight">You&apos;re not in this group</h1>
      <Button asChild className={cn(K_BUTTON, "mt-4")}>
        <Link href="/groups">Your groups</Link>
      </Button>
    </KCard>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-11 w-40" />
      <Skeleton className="h-32 w-full rounded-[20px]" />
      <Skeleton className="h-40 w-full rounded-[20px]" />
    </div>
  );
}
