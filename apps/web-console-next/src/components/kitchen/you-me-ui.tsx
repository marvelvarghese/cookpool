"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import type { AuthUser } from "@saas/contracts/auth";
import { cn } from "@/lib/cn";
import { wrap } from "@/lib/api";
import { useSession } from "@/lib/session";
import { signOutOfThisDevice } from "@/lib/sign-out";
import { isOffline } from "@/lib/connection";
import { forgetThisDevicePush } from "@/lib/push-device";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { applyNewName } from "@/components/kitchen/data";
import { K_CARD, K_QUIET } from "@/components/kitchen/kit";
import { NoticeBox, PersonAvatar, SIGN_IN_INPUT } from "@/components/kitchen/sign-in-ui";
import { NAME_LABEL, NAME_MAX, cleanDisplayName, namePrefill, saveNameOutcome, type SignInNotice } from "@/components/kitchen/sign-in";
import {
  CHANGE_NAME,
  nameToSave,
  personInitials,
  shownName,
} from "@/components/kitchen/you";

/** You's card and sign out, shared by today's You and the canvas You (cookpool-native NV-5: split out so the canvas You does not ship today's page). */

export function MeCard({ user }: { user: AuthUser }) {
  const { client } = useSession();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<SignInNotice | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const editButtonRef = React.useRef<HTMLButtonElement>(null);
  const returnFocus = React.useRef(false);
  const name = shownName(user);

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      editButtonRef.current?.focus();
    }
  }, [editing]);

  const startEdit = () => {
    // No name yet: start from the same guess as the Name step.
    setDraft(user.displayName ?? namePrefill(user.email));
    setNotice(null);
    setEditing(true);
  };

  const close = () => {
    returnFocus.current = true;
    setEditing(false);
    setNotice(null);
  };

  const save = async () => {
    const next = nameToSave(user.displayName, draft);
    if (next === null) {
      // The same name: nothing to send.
      if (cleanDisplayName(draft) !== "") close();
      return;
    }
    setSaving(true);
    setNotice(null);
    const r = await wrap(() => client.auth.updateProfile({ displayName: next }));
    setSaving(false);
    if (r.ok) {
      // The profile in place, and every read that carries names refreshed (CP-9).
      applyNewName(qc, r.data.user);
      close();
      toast({ kind: "success", title: `Saved · ${shownName(r.data.user)}` });
      return;
    }
    const outcome = saveNameOutcome(r.error, r.status);
    // A 401 has already sent the person to sign-in (the kitchen layout).
    if (outcome.kind === "refused") setNotice(outcome.notice);
  };

  const canSave = !saving && cleanDisplayName(draft) !== "";
  const noticeId = notice ? "you-name-notice" : undefined;

  return (
    <section aria-labelledby="you-name" className={cn(K_CARD, "flex flex-col gap-4 p-5")}>
      <div className="flex items-center gap-3.5">
        <PersonAvatar initials={personInitials(user)} className="h-[60px] w-[60px] text-[22px]" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="you-name" className="text-xl font-medium [overflow-wrap:anywhere]">
            {name}
          </h2>
          <span className="truncate text-sm text-muted-foreground">{user.email}</span>
        </div>
      </div>

      {editing ? (
        <form
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) void save();
          }}
        >
          <label htmlFor="you-name-field" className="text-sm font-medium">
            {NAME_LABEL}
          </label>
          <input
            ref={inputRef}
            id="you-name-field"
            name="name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={NAME_MAX}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setNotice(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !saving) {
                e.preventDefault();
                close();
              }
            }}
            aria-invalid={notice ? true : undefined}
            aria-describedby={noticeId}
            className={cn(SIGN_IN_INPUT, "h-[50px]")}
          />
          {notice ? <NoticeBox id={noticeId} notice={notice} /> : null}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={close}
              className={cn("h-[46px] rounded-[14px] text-[15px] font-medium", K_QUIET)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave} loading={saving} className="h-[46px] rounded-[14px] text-[15px] font-medium">
              Save
            </Button>
          </div>
        </form>
      ) : (
        <Button
          ref={editButtonRef}
          type="button"
          variant="ghost"
          onClick={startEdit}
          className={cn("h-[46px] gap-2 rounded-[14px] text-[15px] font-medium", K_QUIET)}
        >
          <Pencil className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden />
          {CHANGE_NAME}
        </Button>
      )}
    </section>
  );
}

/** Sign out of this device: this device's push first, then the session, the cache, and the sign-in page. */
export function useSignOut(): { busy: boolean; signOut: () => void } {
  const { client, setToken } = useSession();
  const qc = useQueryClient();
  const [busy, setBusy] = React.useState(false);

  const signOut = () => {
    if (busy) return;
    setBusy(true);
    void signOutOfThisDevice({
      forgetPush: () => forgetThisDevicePush((endpoint) => client.notifications.unsubscribePush(endpoint), isOffline()),
      logout: () => client.auth.logout(),
      setToken,
      clearCache: () => qc.clear(),
      go: (path) => window.location.replace(path),
    });
  };
  return { busy, signOut };
}

