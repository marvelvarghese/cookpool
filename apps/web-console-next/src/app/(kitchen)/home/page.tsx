"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/** Home went with the Shared Kitchen's tabs (cookpool-shared-kitchen KS-11): `/home` goes to the Pantry. */
export default function HomePage() {
  const router = useRouter();
  React.useEffect(() => router.replace("/pantry"), [router]);
  return null;
}
