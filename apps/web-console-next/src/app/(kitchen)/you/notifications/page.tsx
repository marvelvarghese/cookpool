"use client";

import { BackButton } from "@/components/kitchen/back-ui";
import { NOTIFY_TITLE } from "@/lib/push";
import { newFrame } from "@/lib/features";
import { K_TITLE } from "@/components/kitchen/kit";
import { NotificationsScreen, NotificationsSettings } from "@/components/kitchen/notify-ui";

/**
 * You → Notifications (cookpool-app PW-6, design §4, the `AppNotify`
 * artboard): "Someone set my portion", "A dish to claim", "Someone paid me"
 * and "To-dos on the app icon", each off until turned on — but "A dish to
 * claim" and the live kitchen's kinds are on until turned off (SX-5). Turning one of the
 * first three on asks the phone for permission and subscribes this device;
 * an iPhone in the browser is told to add Cookpool to its Home Screen first.
 * A static page like the others (SM-2); its back control is the shared one (PW-3), whose parent is You.
 * In the new frame it is the Inbox board (cookpool-canvas CV-16): Today and
 * Earlier, each row one action, Mark all read; these switches are its gear's sheet.
 */
export default function NotificationsPage() {
  if (newFrame()) return <NotificationsScreen />;
  return (
    <div className="flex w-full max-w-xl flex-col gap-[18px]">
      <header className="flex items-center gap-1">
        <BackButton />
        <h1 className={K_TITLE}>{NOTIFY_TITLE}</h1>
      </header>
      <NotificationsSettings />
    </div>
  );
}
