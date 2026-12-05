"use client";

import * as React from "react";
import Link from "./link";
import { Bell, ChevronRight, Download, Settings } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import type { NotificationKind, NotificationPreference } from "@saas/contracts/notifications";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useApiQuery, qk } from "@/lib/query";
import { trackWrite } from "@/lib/optimistic";
import { refuseIfOffline } from "@/lib/connection";
import {
  BADGE_ROW,
  BLOCKED_LINE,
  EMAIL_LINE,
  INSTALL_FIRST_LINE,
  NOTIFY_TITLE,
  NOT_YET_LINE,
  NO_PUSH_LINE,
  pushRows,
  SEND_TEST,
  TURN_OFF_FAILED,
  TURN_ON_FAILED,
  badgeAsksPermission,
  badgeRowShown,
  kindsOn,
  notifyDevice,
  pushView,
  shownOn,
  testOutcome,
  turnKindOff,
  turnKindOn,
  withPushRow,
  type DeviceState,
  type NotifyEnv,
  type PushServerPort,
} from "@/lib/push";
import { browserDevice, notificationPermission, readDeviceState, readNotifyEnv, setBadgeOn } from "@/lib/push-device";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { IosInstallSheet } from "./install-ui";
import { WORKER_ON, useBadgeSwitch } from "./notify-device";
import { KS_SURFACE, KsButton, KsPushedScreen } from "@/components/ks";
import { CanvasSheet, CanvasSplit } from "@/components/canvas/kit";
import { splitOpenValue } from "@/components/canvas/split";
import { DeskTarget, useDeskClick, useDeskOpen } from "./desk-pane-ui";
import type { DeskKind } from "./desk-pane";
import { useInstall } from "./install-ui";
import { useBack } from "./back-ui";
import { useProfile } from "./data";
import { useMemberNames } from "./people-data";
import { useInbox } from "./inbox-data";
import { entryAt, useNeedsList, type HomeAsksState, type NeedsEntry } from "./inbox-needs-ui";
import { NeedsLookContext } from "./inbox-row-ui";
import { notifyDay } from "./inbox-needs";
import type { AnsweredAsk } from "./ask-card";
import { PUSH_TITLE } from "./you";
import { NOTIFY_SCREEN, READ_STORE, deviceRows, parseRead, unreadKeys, type DeviceRow } from "./notify-rows";

/**
 * You → Notifications (cookpool-app PW-6, the `AppNotify` artboard): the
 * three kinds and the icon badge, each a switch with its one-line example,
 * off until turned on (dish ready and the live kitchen's on until turned off,
 * SX-5). Turning a kind on is what asks the phone for
 * permission — never on load. The rules are `src/lib/push.ts`.
 */

// RV-18: the kit's card (no border, the soft shadow).
const CARD = `rounded-2xl ${KS_SURFACE}`;

/** The canvas's switch: 52×32, the knob sliding 20px. */
function NotifySwitch({ on, label, busy, onChange }: { on: boolean; label: string; busy?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={busy || undefined}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-8 w-[52px] shrink-0 cursor-pointer rounded-full transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        on ? "bg-emerald-500" : "bg-slate-200 ks-dark:bg-white/15",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute left-[3px] top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none",
          on && "translate-x-5",
        )}
      />
    </button>
  );
}

function SwitchRow({ title, example, last, children }: { title: string; example: React.ReactNode; last?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-h-16 items-center gap-3 py-2", !last && "border-b border-slate-100 ks-dark:border-white/10")}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-bold text-slate-900 ks-dark:text-white">{title}</span>
        <span className="text-xs text-slate-500 ks-dark:text-slate-400">{example}</span>
      </div>
      {children}
    </div>
  );
}

/** The badge row's example: the count as the icon would show it. */
function BadgeExample() {
  return (
    <span className="mt-0.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-cp-expired px-1.5 text-xs font-medium text-cp-expired-tint">
      <span className="sr-only">For example </span>
      {BADGE_ROW.example}
    </span>
  );
}

/** You's row: opens this page. */
export function NotificationsRow() {
  return (
    <Link
      href="/you/notifications"
      className={cn("pressable flex min-h-[60px] items-center gap-3 rounded-2xl px-5 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", KS_SURFACE)}
    >
      <span aria-hidden className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-emerald-50 text-emerald-600 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400">
        <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1 text-sm font-bold text-slate-900 ks-dark:text-white">{NOTIFY_TITLE}</span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/**
 * The push settings, below prod's page header and in the new frame's
 * settings sheet (CV-16): this device's switches for each kind, the icon
 * badge, Send me a test, and the lines for a phone that cannot.
 */
export function NotificationsSettings() {
  const [env, setEnv] = React.useState<NotifyEnv | null>(null);
  const [ua, setUa] = React.useState("");
  React.useEffect(() => {
    setEnv(readNotifyEnv(WORKER_ON));
    setUa(navigator.userAgent);
  }, []);
  const { client } = useSession();
  const device = env ? notifyDevice(env) : null;
  const key = useApiQuery(qk.pushKey(), () => wrap(() => client.notifications.pushKey()), { enabled: device === "push" });
  const view = device
    ? pushView(device, { publicKey: key.data ? key.data.publicKey : undefined, failed: !key.data && !!key.error })
    : "loading";
  const [blocked, setBlocked] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const badgeRow = env !== null && badgeRowShown(env) ? <BadgeSwitchRow env={env} onBlocked={() => setBlocked(true)} /> : null;

  return (
    <>
      {view === "install-first" ? (
        <section aria-label="Install first" className={cn(CARD, "flex flex-col gap-3 p-4")}>
          <span className="text-sm font-bold text-slate-900 ks-dark:text-white">{INSTALL_FIRST_LINE}</span>
          <KsButton variant="emerald" onClick={() => setSheetOpen(true)} className="self-start px-4">
            How
          </KsButton>
          <IosInstallSheet open={sheetOpen} onOpenChange={setSheetOpen} userAgent={ua} />
        </section>
      ) : view === "switches" && key.data?.publicKey ? (
        <PushSwitches publicKey={key.data.publicKey} badgeRow={badgeRow} blocked={blocked} setBlocked={setBlocked} />
      ) : view === "loading" ? (
        <Skeleton aria-hidden className="h-[264px] w-full rounded-2xl" />
      ) : view === "error" ? (
        <RetryCard onRetry={key.reload} />
      ) : (
        <>
          <p className={cn(view === "no-push" ? "text-sm font-bold text-slate-900 ks-dark:text-white" : "text-xs text-slate-500 ks-dark:text-slate-400")}>
            {view === "no-push" ? NO_PUSH_LINE : NOT_YET_LINE}
          </p>
          {badgeRow ? <section aria-label="What to tell you" className={cn(CARD, "px-4 py-1")}>{badgeRow}</section> : null}
        </>
      )}
      {blocked && view !== "switches" ? <BlockedLine /> : null}
      <p className="text-xs text-slate-500 ks-dark:text-slate-400">{EMAIL_LINE}</p>
    </>
  );
}

function BlockedLine() {
  return (
    <p role="status" className="text-[13px] font-normal text-destructive">
      {BLOCKED_LINE}
    </p>
  );
}

function RetryCard({ onRetry }: { onRetry: () => void }) {
  return (
    <section className={cn(CARD, "flex flex-wrap items-center justify-between gap-3 p-4")}>
      <span className="text-sm font-bold text-slate-900 ks-dark:text-white">Couldn&apos;t load your notifications</span>
      <KsButton variant="secondary" onClick={onRetry}>
        Try again
      </KsButton>
    </section>
  );
}

type PrefsRead = { preferences: NotificationPreference[] };

/** The three kinds (and the badge), once the server's key is known. */
function PushSwitches({
  publicKey,
  badgeRow,
  blocked,
  setBlocked,
}: {
  publicKey: string;
  badgeRow: React.ReactNode;
  blocked: boolean;
  setBlocked: (b: boolean) => void;
}) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const prefs = useApiQuery<PrefsRead>(qk.pushPrefs(), () => wrap(() => client.notifications.getPreferences({ channel: "push" })));
  const [deviceState, setDeviceState] = React.useState<DeviceState | null>(null);
  const [flipping, setFlipping] = React.useState<Partial<Record<NotificationKind, boolean>>>({});
  const [testing, setTesting] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    void readDeviceState().then((s) => {
      if (live) setDeviceState(s);
    });
    return () => {
      live = false;
    };
  }, []);

  if (prefs.loading || !deviceState) return <Skeleton aria-hidden className="h-[264px] w-full rounded-2xl" />;
  if (!prefs.data) return <RetryCard onRetry={prefs.reload} />;

  const kinds = kindsOn(prefs.data.preferences);
  const server: PushServerPort = {
    subscribePush: (s) => client.notifications.subscribePush(s),
    setPushKinds: (k) => client.notifications.setPushKinds(k),
  };
  const settle = (kind: NotificationKind) =>
    setFlipping((f) => {
      const next = { ...f };
      delete next[kind];
      return next;
    });
  const keep = (row: NotificationPreference) => qc.setQueryData<PrefsRead>(qk.pushPrefs(), (d) => withPushRow(d, row));

  // Shown at once (SM-5): the switch moves now, and goes back exactly as it
  // was if the phone or the server says no. The write is counted as on its
  // way, so the update offer waits for it.
  const flip = (kind: NotificationKind, on: boolean) => {
    if (flipping[kind] !== undefined || refuseIfOffline()) return;
    setBlocked(false);
    setFlipping((f) => ({ ...f, [kind]: on }));
    if (on) {
      // Called in the tap itself: its first step is the permission prompt.
      const job = turnKindOn(kind, publicKey, browserDevice, server);
      void trackWrite(qc, job).then((r) => {
        settle(kind);
        if (r.ok) {
          keep(r.preference);
          setDeviceState({ permission: "granted", endpoint: r.endpoint });
        } else if (r.reason === "blocked") {
          setBlocked(true);
          setDeviceState((s) => (s ? { ...s, permission: "denied" } : s));
        } else if (r.reason === "failed") {
          toast({ kind: "error", title: TURN_ON_FAILED });
        }
      });
      return;
    }
    void trackWrite(qc, turnKindOff(kind, server)).then((row) => {
      settle(kind);
      if (row) keep(row);
      else toast({ kind: "error", title: TURN_OFF_FAILED });
    });
  };

  const shown = pushRows(true).map((row) => ({ ...row, on: shownOn(row.kind, kinds, deviceState, flipping[row.kind]) }));
  const anyOn = shown.some((row) => row.on && flipping[row.kind] === undefined);

  const sendTest = async () => {
    if (testing || refuseIfOffline()) return;
    setTesting(true);
    const r = await wrap(() => client.notifications.sendTestPush(deviceState.endpoint ?? undefined));
    setTesting(false);
    const outcome = testOutcome(r.ok ? r.data : null);
    toast({ kind: outcome.ok ? "success" : "error", title: outcome.title });
  };

  return (
    <>
      <section aria-label="What to tell you" className={cn(CARD, "px-4 py-1")}>
        {shown.map((row, i) => (
          <SwitchRow key={row.kind} title={row.title} example={row.example} last={!badgeRow && i === shown.length - 1}>
            <NotifySwitch on={row.on} label={row.title} busy={flipping[row.kind] !== undefined} onChange={(on) => flip(row.kind, on)} />
          </SwitchRow>
        ))}
        {badgeRow}
      </section>
      {blocked ? <BlockedLine /> : null}
      {anyOn ? (
        <button
          type="button"
          onClick={() => void sendTest()}
          disabled={testing}
          className="-my-1 min-h-11 self-start rounded-lg px-1 text-sm font-bold text-emerald-600 ks-dark:text-emerald-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {SEND_TEST}
        </button>
      ) : null}
    </>
  );
}

/**
 * "To-dos on the app icon": this device only, no server. In WebKit the icon
 * shows a badge only with notification permission, so there turning it on
 * asks for it too.
 */
function BadgeSwitchRow({ env, onBlocked }: { env: NotifyEnv; onBlocked: () => void }) {
  const on = useBadgeSwitch();
  const [asking, setAsking] = React.useState(false);
  const flip = (next: boolean) => {
    if (asking) return;
    if (!next || !badgeAsksPermission(env) || typeof Notification === "undefined" || notificationPermission() === "granted") {
      setBadgeOn(next);
      return;
    }
    setAsking(true);
    void Notification.requestPermission()
      .then((answer) => {
        if (answer === "granted") setBadgeOn(true);
        else if (answer === "denied") onBlocked();
      })
      .catch(() => undefined)
      .finally(() => setAsking(false));
  };
  return (
    <SwitchRow title={BADGE_ROW.title} example={<BadgeExample />} last>
      <NotifySwitch on={on || asking} label={BADGE_ROW.title} busy={asking} onChange={flip} />
    </SwitchRow>
  );
}

// ── The new frame's screen: the Inbox board (cookpool-canvas CV-16) ──

/**
 * Notifications, exactly the Inbox board: round Back, "Notifications" and
 * Mark all read; TODAY and EARLIER, each a white card of rows with one
 * action. The rows are Home's Needs you (`useNeedsList`, so the two agree:
 * Home shows the first of them), then what the device asks of you — Install
 * Cookpool and Turn on notifications, which the quiet frame took off Home
 * (CV-3). The gear opens the push settings that were this page.
 */
const NOTIFY_PANE: readonly DeskKind[] = ["dish", "person", "post"];

export function NotificationsScreen() {
  // DK-10: from 1024px the list beside the row's target where it is an in-app screen (a dish, a person, a post); other rows navigate as today.
  const [open, setOpen] = useDeskOpen(NOTIFY_PANE);
  const onClickCapture = useDeskClick(NOTIFY_PANE, setOpen);
  const profile = useProfile();
  const meId = profile.data?.id ?? null;
  const names = useMemberNames();
  const inbox = useInbox();
  const asks = useScreenAsks();
  const list = useNeedsList({ inbox, meId, names, asks });
  const back = useBack();
  const [settings, setSettings] = React.useState(false);
  const install = useInstall();
  const [iosSheet, setIosSheet] = React.useState(false);
  const pushOff = usePushOff(settings);
  const [read, setRead] = React.useState<ReadonlySet<string>>(() => new Set());
  React.useEffect(() => {
    try {
      setRead(parseRead(window.localStorage.getItem(READ_STORE)));
    } catch {
      /* no storage: nothing read yet */
    }
  }, []);

  // Installing shows as a row only where one tap does it (the prompt, or the iPhone steps); a browser menu is You's line.
  const way = install.way === "prompt" || install.way === "ios" ? install.way : null;
  const device = deviceRows({ install: way, pushOff });
  const today = list.entries.filter((e) => notifyDay(entryAt(e), list.now) === "today");
  const earlier = list.entries.filter((e) => notifyDay(entryAt(e), list.now) === "earlier");
  const keys = [...list.entries.map((e) => e.key), ...device.map((d) => d.key)];
  const unread = unreadKeys(keys, read);

  const markAll = () => {
    const next = new Set([...read, ...keys]);
    setRead(next);
    try {
      window.localStorage.setItem(READ_STORE, JSON.stringify([...next].slice(-300)));
    } catch {
      /* kept for this visit only */
    }
  };
  const deviceAction = (row: DeviceRow) => {
    if (row.key === "device:push") setSettings(true);
    else if (way === "ios") setIosSheet(true);
    else void install.prompt();
  };
  const rowsCard = (rows: readonly NeedsEntry[], look: "today" | "earlier", extra?: React.ReactNode) => (
    <NeedsLookContext.Provider value={look}>
      <ul className={cn("divide-y divide-slate-100 overflow-hidden rounded-2xl ks-dark:divide-white/10", KS_SURFACE)}>
        {rows.map((e) => {
          const isUnread = unread.includes(e.key);
          return (
            <li
              key={e.key}
              className={cn(
                "relative flex items-center gap-2 px-4 py-1.5",
                isUnread && "bg-emerald-50/70 ks-dark:bg-emerald-500/10",
              )}
            >
              <div className="min-w-0 flex-1">{list.renderRow(e)}</div>
              {isUnread ? (
                <span aria-label="New" className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
              ) : null}
            </li>
          );
        })}
        {extra}
      </ul>
    </NeedsLookContext.Provider>
  );
  const deviceItems = device.map((row) => {
    const isUnread = unread.includes(row.key);
    return (
      <li
        key={row.key}
        className={cn(
          "relative flex min-h-[64px] items-center gap-3 px-4 py-2.5",
          isUnread && "bg-emerald-50/70 ks-dark:bg-emerald-500/10",
        )}
      >
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 ks-dark:bg-emerald-500/15 ks-dark:text-emerald-400"
        >
          {row.key === "device:push" ? <Bell className="h-5 w-5" strokeWidth={2} /> : <Download className="h-5 w-5" strokeWidth={2} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900 ks-dark:text-white">{row.title}</span>
          <span className="block truncate text-xs text-slate-500 ks-dark:text-slate-400">{row.sub}</span>
        </span>
        <KsButton variant="secondary" onClick={() => deviceAction(row)}>
          {row.action}
        </KsButton>
        {isUnread ? <span aria-label="New" className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" /> : null}
      </li>
    );
  });

  return (
    <CanvasSplit open={splitOpenValue(open)} label="Notification" empty="Pick a notification">
    <KsPushedScreen
      title={NOTIFY_SCREEN.title}
      onBack={back}
      action={
        <div className="flex items-center gap-2">
          <button type="button" onClick={markAll} disabled={unread.length === 0} className="pressable text-xs font-bold text-emerald-600 disabled:opacity-40 ks-dark:text-emerald-400">
            {NOTIFY_SCREEN.markAll}
          </button>
          <button type="button" onClick={() => setSettings(true)} aria-label={NOTIFY_SCREEN.settings} className={cn("pressable grid h-10 w-10 place-items-center rounded-full text-slate-700 ks-dark:text-slate-200", KS_SURFACE)}>
            <Settings className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
          </button>
        </div>
      }
    >
    <div data-notify="canvas" onClickCapture={onClickCapture} className="flex w-full flex-col gap-2.5">
      {inbox.loading ? (
        <ul aria-busy="true" className={cn("divide-y divide-slate-100 overflow-hidden rounded-2xl ks-dark:divide-white/10", KS_SURFACE)}>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5">
              <span className="h-10 w-10 shrink-0 rounded-full bg-slate-100 ks-dark:bg-white/10" />
              <span className="flex-1 space-y-2">
                <span className="block h-3.5 w-3/4 rounded bg-slate-100 ks-dark:bg-white/10" />
                <span className="block h-3 w-1/2 rounded bg-slate-100 ks-dark:bg-white/5" />
              </span>
            </li>
          ))}
        </ul>
      ) : inbox.error ? (
        <RetryCard onRetry={inbox.reload} />
      ) : (
        <>
          {today.length > 0 ? (
            <>
              <h2 className="pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400">{NOTIFY_SCREEN.today}</h2>
              {rowsCard(today, "today")}
            </>
          ) : null}
          {earlier.length > 0 || device.length > 0 ? (
            <>
              <h2 className="pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 ks-dark:text-slate-400">{NOTIFY_SCREEN.earlier}</h2>
              {rowsCard(earlier, "earlier", deviceItems)}
            </>
          ) : null}
          {today.length === 0 && earlier.length === 0 && device.length === 0 ? (
            <section className="flex flex-col items-center px-8 py-20 text-center">
              <span
                aria-hidden
                className={cn("flex h-16 w-16 items-center justify-center rounded-full", KS_SURFACE)}
              >
                <Bell className="h-7 w-7 text-slate-400" strokeWidth={1.8} />
              </span>
              <p className="mt-4 font-ks-display text-[17px] font-bold text-slate-900 ks-dark:text-white">{NOTIFY_SCREEN.empty}</p>
              <p className="mt-1 max-w-[280px] text-sm text-slate-500 ks-dark:text-slate-400">{NOTIFY_SCREEN.emptyLine}</p>
            </section>
          ) : null}
        </>
      )}
      {list.menuSheet}
      {way === "ios" ? <IosInstallSheet open={iosSheet} onOpenChange={setIosSheet} userAgent={install.userAgent} /> : null}
      <CanvasSheet open={settings} onClose={() => setSettings(false)} title={PUSH_TITLE}>
        <div className="flex max-h-[70dvh] flex-col gap-[18px] overflow-y-auto pb-4">{settings ? <NotificationsSettings /> : null}</div>
      </CanvasSheet>
    </div>
    </KsPushedScreen>
    <DeskTarget open={open} onClose={() => setOpen(null)} />
    </CanvasSplit>
  );
}

/** The asks answered here (each row stays, with Undo, after the inbox moves on), as Home keeps them. */
function useScreenAsks(): HomeAsksState {
  const [answered, setAnsweredMap] = React.useState<ReadonlyMap<string, AnsweredAsk>>(new Map());
  const setAnswered = React.useCallback((id: string, a: AnsweredAsk | null) => {
    setAnsweredMap((m) => {
      const next = new Map(m);
      if (a) next.set(id, a);
      else next.delete(id);
      return next;
    });
  }, []);
  return { answered, setAnswered, highlight: null };
}

/**
 * True when this device can get push and no kind is on here (or the phone
 * has not granted it): the list's Turn on notifications row. Read again each
 * time the settings sheet closes (`settingsOpen`).
 */
function usePushOff(settingsOpen: boolean): boolean {
  const { client } = useSession();
  const [env, setEnv] = React.useState<NotifyEnv | null>(null);
  React.useEffect(() => setEnv(readNotifyEnv(WORKER_ON)), []);
  const canPush = env !== null && notifyDevice(env) === "push";
  const key = useApiQuery(qk.pushKey(), () => wrap(() => client.notifications.pushKey()), { enabled: canPush });
  const live = canPush && !!key.data?.publicKey;
  const prefs = useApiQuery<PrefsRead>(qk.pushPrefs(), () => wrap(() => client.notifications.getPreferences({ channel: "push" })), { enabled: live });
  const [state, setState] = React.useState<DeviceState | null>(null);
  React.useEffect(() => {
    if (!live || settingsOpen) return;
    let on = true;
    void readDeviceState().then((s) => {
      if (on) setState(s);
    });
    return () => {
      on = false;
    };
  }, [live, settingsOpen]);
  if (!live || !prefs.data || !state) return false;
  const kinds = kindsOn(prefs.data.preferences);
  return !pushRows(true).some((row) => shownOn(row.kind, kinds, state));
}
