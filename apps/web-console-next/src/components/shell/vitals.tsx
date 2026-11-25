"use client";

import * as React from "react";
import { startVitals } from "@/lib/vitals";

/** cookpool-native NV-3: starts field vitals once (lib/vitals.ts). Renders nothing. */
export function Vitals(): null {
  React.useEffect(() => startVitals(), []);
  return null;
}
