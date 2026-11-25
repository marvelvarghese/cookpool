import * as React from "react";
import { CV_DESK_PAGE } from "@/components/canvas/kit";
import { newFrame } from "@/lib/features";

/**
 * A single page at desktop (cookpool-desktop DK-6): an item, Add item, the
 * list and the run are capped at 720px and centred from 1024px, in the new
 * frame only. Below 1024px the wrapper adds no style, and prod renders the
 * page bare, as before.
 */
export function DeskPage({ children }: { children: React.ReactNode }) {
  if (!newFrame()) return <>{children}</>;
  return (
    <div data-desk-page="" className={CV_DESK_PAGE}>
      {children}
    </div>
  );
}
