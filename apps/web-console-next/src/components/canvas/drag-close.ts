"use client";

import * as React from "react";
import { SETTLE_EASE, SETTLE_MS, listenForDrags, sheetDragCloses, sheetDragRule } from "@/lib/gestures";

/** The canvas sheets' own slide (canvas.css `.cv-sheet` / `.cv-panel`): the drag's offset is cleared after it. */
export const CV_SLIDE_MS = 550;
/** After a drag asked to close, the layer must be closing this soon; else its owner kept it open, and it springs back. */
const CLOSING_CHECK_MS = 400;

/**
 * cookpool-native NV-7: drag a canvas sheet or panel down to close it.
 *
 * The same rule as the older sheets (components/ui/sheet-drag.ts, PW-7):
 * a drag down that starts on the handle or the header, or on a list scrolled
 * to its top, moves the layer with the finger (the CSS `translate` property,
 * so the layer's own `transform` slide carries on from where the finger let
 * go) and fades the veil with it. Past 80 px, or a flick, it closes exactly
 * as the veil, Escape or Back close it (`onClose`); short of that it springs
 * back. A list scrolled down keeps its scroll; text fields and anything
 * marked `data-gestures="off"` keep their own drags. Touch only, and only on
 * the phone (`enabled`): from 1024px the layer is a centred dialog.
 *
 * Listeners are passive until a drag is claimed (#263's rule), so scrolling
 * inside the sheet never waits on script.
 */
export function useDragToClose(
  sheet: React.RefObject<HTMLElement | null>,
  veil: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  onClose: () => void,
): void {
  const close = React.useRef(onClose);
  close.current = onClose;
  React.useEffect(() => {
    const node = sheet.current;
    if (!enabled || !node) return;
    return attachDragToClose(node, () => veil.current, () => close.current());
  }, [sheet, veil, enabled]);
}

/** The layer and its veil, as far as the drag touches them (real elements, or fakes in tests). */
export interface DragLayer extends EventTarget {
  readonly dataset: { open?: string };
  readonly style: { transition: string; translate: string };
  readonly offsetHeight: number;
  readonly isConnected: boolean;
}
export interface DragVeil {
  readonly style: { transition: string; opacity: string };
}

/**
 * The drag itself, on `node` (open while `data-open="true"`): returns the
 * stop, which also hands the layer back to its stylesheet.
 */
export function attachDragToClose(node: DragLayer, veilOf: () => DragVeil | null, onClose: () => void, now?: () => number): () => void {
  let height = 1;
  let check: ReturnType<typeof setTimeout> | undefined;
  let clear: ReturnType<typeof setTimeout> | undefined;

  const place = (dy: number, settle: boolean) => {
    const ease = `${SETTLE_MS}ms ${SETTLE_EASE}`;
    node.style.transition = settle ? `translate ${ease}, transform .55s cubic-bezier(.22,1,.36,1), visibility 0s` : "none";
    node.style.translate = dy > 0 ? `0 ${dy}px` : "";
    const v = veilOf();
    if (!v) return;
    v.style.transition = settle ? `opacity ${ease}` : "none";
    v.style.opacity = dy > 0 ? Math.max(0, 1 - dy / height).toFixed(3) : "";
  };
  // Hand the layer back to its stylesheet: no inline offset, transition or fade left over.
  const reset = () => {
    node.style.transition = "";
    node.style.translate = "";
    const v = veilOf();
    if (v) {
      v.style.transition = "";
      v.style.opacity = "";
    }
  };

  const stop = listenForDrags(node, {
    begin(_start, target) {
      if (node.dataset.open !== "true") return null;
      clearTimeout(clear);
      height = Math.max(1, node.offsetHeight);
      return sheetDragRule(target, node as unknown as Parameters<typeof sheetDragRule>[1]);
    },
    move(_dx, dy) {
      place(Math.max(0, dy), false);
    },
    end(drag, cancelled) {
      if (cancelled || !sheetDragCloses(drag.dy, drag.vy)) {
        place(0, true);
        return;
      }
      // The layer's own slide (its stylesheet transition) carries on from
      // where the finger let go; the veil fades the rest of the way.
      node.style.transition = "";
      const v = veilOf();
      if (v) {
        v.style.transition = `opacity ${SETTLE_MS}ms ${SETTLE_EASE}`;
        v.style.opacity = "0";
      }
      onClose();
      check = setTimeout(() => {
        if (node.isConnected && node.dataset.open === "true") place(0, true);
      }, CLOSING_CHECK_MS);
      clear = setTimeout(() => {
        if (node.dataset.open !== "true") reset();
      }, CV_SLIDE_MS + 50);
    },
  }, now);
  return () => {
    stop();
    clearTimeout(check);
    clearTimeout(clear);
    reset();
  };
}
