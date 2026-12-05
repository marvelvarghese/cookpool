"use client";

import { CookSessionScreen } from "@/components/kitchen/cook-session-screen";

/**
 * Cooking (cookpool-recipes RC-6, design §4.2): the session, blank or from a
 * recipe (`?recipe=rcp_…&f=450`), kept on this device until Finish posts it
 * (`CookSessionScreen`).
 */
export default function CookSessionPage() {
  return <CookSessionScreen />;
}
