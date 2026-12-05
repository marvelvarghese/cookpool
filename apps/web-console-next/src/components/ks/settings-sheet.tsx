"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Ban, Bell, Bot, ChevronRight, Compass, Download, ExternalLink, LogOut, Settings, UtensilsCrossed, Users, Wallet } from "lucide-react";
import { splitecoAppUrl } from "@/lib/app-config";
import { cannotInstallLine } from "@/lib/install";
import { LOOK_KEY, applyLook, parseLook, type Look } from "@/lib/look";
import { useProfile } from "@/components/kitchen/data";
import { useMyCommunityProfile } from "@/components/kitchen/community-data";
import { IosInstallSheet, useInstall } from "@/components/kitchen/install-ui";
import { useSignOut } from "@/components/kitchen/you-me-ui";
import { shownName } from "@/components/kitchen/you";
import { useKitchenRouter } from "@/components/kitchen/transition-ui";
import { cn } from "@/lib/cn";
import { KsSheet, KsSheetHeader } from "./sheet";
import { KsAvatar, KsButton, KsGlassCard, KsSegmented, KS_SURFACE } from "./ui";
import { ksToast } from "./toast";
import { KS_PROFILE_HREF, KS_SETTINGS_ROWS, appearanceSubtitle, appearanceToast, shownLook, type KsSettingsRowId } from "./settings";

const ICONS: Record<KsSettingsRowId, React.ComponentType<{ className?: string }>> = {
  notifications: Bell,
  groups: Users,
  cooks: UtensilsCrossed,
  community: Users,
  explore: Compass,
  install: Download,
  assistants: Bot,
  blocked: Ban,
  account: Settings,
  spliteco: Wallet,
  signout: LogOut,
};

/** The Appearance setting (lib/look.ts), shown as Light/Dark: System resolves to the phone's scheme. */
function useKsLook(): ["light" | "dark", (next: "light" | "dark") => void] {
  const [look, setLook] = React.useState<Look>("system");
  const [phoneDark, setPhoneDark] = React.useState(false);
  React.useEffect(() => {
    try {
      setLook(parseLook(window.localStorage.getItem(LOOK_KEY)));
    } catch {
      // Storage blocked: System.
    }
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    setPhoneDark(!!mq?.matches);
  }, []);
  const choose = (next: "light" | "dark") => {
    setLook(next);
    applyLook(next, document.documentElement);
    try {
      window.localStorage.setItem(LOOK_KEY, next);
    } catch {
      // Storage blocked: the look holds until the page is closed.
    }
    ksToast(appearanceToast(next));
  };
  return [shownLook(look, phoneDark), choose];
}

/** Settings & Profile (cookpool-shared-kitchen KS-10): the Cook avatar's sheet, `/cook?sheet=settings`. */
export function KsSettingsSheet() {
  const params = useSearchParams();
  const router = useKitchenRouter();
  const open = params?.get("sheet") === "settings";
  const close = React.useCallback(() => router.replace("/cook"), [router]);
  return (
    <KsSheet open={open} onClose={close} label="Settings & Profile">
      {open ? <SettingsBody onClose={close} /> : null}
    </KsSheet>
  );
}

function SettingsBody({ onClose }: { onClose: () => void }) {
  const router = useKitchenRouter();
  const profile = useProfile();
  const mine = useMyCommunityProfile();
  const user = profile.data;
  const name = user ? shownName(user) : "";
  const handle = mine.data?.profile?.handle ?? null;
  const [look, chooseLook] = useKsLook();
  const install = useInstall();
  const [iosOpen, setIosOpen] = React.useState(false);
  const [confirmOut, setConfirmOut] = React.useState(false);
  const { busy, signOut } = useSignOut();

  const installLine = install.way && install.way !== "installed" ? cannotInstallLine(install.way) : null;

  const act = (id: KsSettingsRowId, href: string | null) => {
    if (href) return router.push(href);
    if (id === "install") {
      if (install.way === "ios") setIosOpen(true);
      else if (install.way === "installed") ksToast("Cookpool is installed");
      else if (installLine) ksToast(installLine);
      else void install.prompt();
    } else if (id === "spliteco") {
      const url = splitecoAppUrl();
      if (url) window.open(url, "_blank", "noopener");
      else router.push("/spliteco");
    } else if (id === "signout") setConfirmOut(true);
  };

  return (
    <div className="space-y-4 px-5 pb-6 pt-1">
      <KsSheetHeader title="Settings & Profile" onClose={onClose} />

      <button
        type="button"
        onClick={() => router.push(KS_PROFILE_HREF)}
        className={cn("pressable flex w-full items-center gap-3 rounded-2xl p-3 text-left", KS_SURFACE)}
      >
        <KsAvatar name={name || null} index={0} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-900 ks-dark:text-white">{name || " "}</p>
          <p className="truncate text-xs text-slate-500 ks-dark:text-slate-400">{handle ? `@${handle}` : user?.email ?? ""}</p>
        </div>
        <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />
      </button>

      <KsGlassCard className="flex items-center justify-between p-4">
        <div>
          <p className="text-sm font-bold text-slate-900 ks-dark:text-white">Appearance</p>
          <p className="text-xs text-slate-500 ks-dark:text-slate-400">{appearanceSubtitle(look)}</p>
        </div>
        <KsSegmented
          label="Appearance"
          className="w-36 bg-white ks-dark:bg-black/30"
          value={look}
          onChange={(v) => v !== look && chooseLook(v)}
          options={[
            { id: "light", label: "Light", activeClassName: "bg-[#0F172A] text-white" },
            { id: "dark", label: "Dark", activeClassName: "bg-emerald-500 text-slate-950" },
          ]}
        />
      </KsGlassCard>

      <div className={cn("overflow-hidden rounded-2xl", KS_SURFACE)}>
        {KS_SETTINGS_ROWS.map((row, i) => {
          const Icon = ICONS[row.id];
          const danger = row.id === "signout";
          const external = row.id === "spliteco";
          return (
            <button
              key={row.id}
              type="button"
              data-ks-settings-row={row.id}
              onClick={() => act(row.id, row.href)}
              className={cn(
                "pressable flex w-full items-center gap-3 px-4 py-3 text-left",
                i > 0 && "border-t border-slate-100 ks-dark:border-white/5",
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  danger ? "bg-rose-50 text-rose-600 ks-dark:bg-rose-500/15 ks-dark:text-rose-400" : "bg-slate-100 text-slate-600 ks-dark:bg-white/10 ks-dark:text-slate-300",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm font-semibold", danger ? "text-rose-600 ks-dark:text-rose-400" : "text-slate-900 ks-dark:text-white")}>{row.label}</span>
                <span className="block truncate text-xs text-slate-500 ks-dark:text-slate-400">{row.hint}</span>
              </span>
              {external ? <ExternalLink className="h-4 w-4 text-slate-400" aria-hidden /> : danger ? null : <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />}
            </button>
          );
        })}
      </div>

      {confirmOut ? (
        <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 ks-dark:border-rose-500/30 ks-dark:bg-rose-500/10">
          <p className="text-sm font-semibold text-slate-900 ks-dark:text-white">Sign out? You can sign back in with SplitEco.</p>
          <div className="grid grid-cols-2 gap-2">
            <KsButton variant="secondary" onClick={() => setConfirmOut(false)}>Cancel</KsButton>
            <KsButton variant="danger" onClick={signOut} disabled={busy} aria-busy={busy || undefined}>Sign out</KsButton>
          </div>
        </div>
      ) : null}

      {install.way === "ios" ? <IosInstallSheet open={iosOpen} onOpenChange={setIosOpen} userAgent={install.userAgent} /> : null}
    </div>
  );
}
