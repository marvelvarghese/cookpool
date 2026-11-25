import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { CV_SLIDE_MS, attachDragToClose, type DragLayer, type DragVeil } from "@/components/canvas/drag-close";
import { SHEET_CLOSE_PX } from "@/lib/gestures";

// cookpool-native NV-7: every canvas sheet and panel (and the Kitchen's
// amount sheet) drags down to close on the phone, as the older Radix sheets
// did (PW-7): it follows the finger, the veil fades with it, past 80 px or a
// flick it closes as the veil and Back close it, short of that it springs back.

const APP = `${cwd()}/../../apps/web-console-next`;

type Finger = { identifier: number; clientX: number; clientY: number };
const finger = (y: number): Finger => ({ identifier: 1, clientX: 180, clientY: y });
function touch(type: string, touches: Finger[], changed: Finger[] = touches): Event {
  const e = new Event(type, { cancelable: type !== "touchcancel" });
  Object.defineProperties(e, { touches: { value: touches }, changedTouches: { value: changed } });
  return e;
}

class FakeLayer extends EventTarget implements DragLayer {
  dataset: { open?: string } = { open: "true" };
  style = { transition: "", translate: "" };
  offsetHeight = 400;
  isConnected = true;
  // What the gesture rules read of an element (lib/gestures ElementLike).
  parentElement = null;
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 400;
  scrollWidth = 375;
  clientHeight = 400;
  clientWidth = 375;
  closest(): null {
    return null;
  }
}

function setup() {
  const layer = new FakeLayer();
  const veil: DragVeil = { style: { transition: "", opacity: "" } };
  let clock = 0;
  const onClose = Object.assign(
    () => {
      onClose.calls += 1;
      if (!onClose.refuse) layer.dataset.open = "false";
    },
    { calls: 0, refuse: false },
  );
  const stop = attachDragToClose(layer, () => veil, onClose, () => clock);
  /** A drag from y=100 down by `dy`, in `steps` moves over `ms`. */
  const drag = (dy: number, ms: number, steps = 6) => {
    clock = 0;
    layer.dispatchEvent(touch("touchstart", [finger(100)]));
    for (let i = 1; i <= steps; i++) {
      clock = (ms * i) / steps;
      layer.dispatchEvent(touch("touchmove", [finger(100 + (dy * i) / steps)]));
    }
    layer.dispatchEvent(touch("touchend", [], [finger(100 + dy)]));
  };
  return { layer, veil, onClose, stop, drag, move: (y: number, at: number) => ((clock = at), layer.dispatchEvent(touch("touchmove", [finger(y)]))) };
}

beforeAll(() => {
  // The rules ask whether anything between the finger and the layer scrolls.
  (globalThis as { getComputedStyle?: unknown }).getComputedStyle = () => ({ overflowX: "visible", overflowY: "visible" });
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("drag a canvas sheet down to close it", () => {
  it("follows the finger and fades the veil with it", () => {
    const { layer, veil, move } = setup();
    layer.dispatchEvent(touch("touchstart", [finger(100)]));
    move(140, 100);
    move(200, 200);
    expect(layer.style.translate).toBe("0 100px");
    expect(layer.style.transition).toBe("none");
    expect(veil.style.opacity).toBe("0.750");
  });

  it(`closes past ${SHEET_CLOSE_PX} px, letting its own slide finish, then hands the layer back`, async () => {
    const { layer, veil, onClose, drag } = setup();
    drag(120, 600);
    expect(onClose.calls).toBe(1);
    expect(layer.style.transition).toBe(""); // the stylesheet's slide carries on
    expect(layer.style.translate).toBe("0 120px"); // from where the finger let go
    expect(veil.style.opacity).toBe("0");
    await wait(CV_SLIDE_MS + 80);
    expect(layer.style.translate).toBe("");
    expect(veil.style.opacity).toBe("");
  });

  it("springs back short of it", () => {
    const { layer, veil, onClose, drag } = setup();
    drag(40, 600);
    expect(onClose.calls).toBe(0);
    expect(layer.style.translate).toBe("");
    expect(layer.style.transition).toContain("translate");
    expect(veil.style.opacity).toBe("");
  });

  it("a flick closes it even when short", () => {
    const { onClose, drag } = setup();
    drag(50, 40);
    expect(onClose.calls).toBe(1);
  });

  it("springs back when its owner keeps it open", async () => {
    const { layer, onClose, drag } = setup();
    onClose.refuse = true; // a sheet that refuses to close (a save in flight)
    drag(150, 600);
    await wait(450);
    expect(layer.style.translate).toBe("");
  });

  it("an upward drag, or a closed layer, is left alone", () => {
    const up = setup();
    up.drag(-120, 600);
    expect(up.onClose.calls).toBe(0);
    expect(up.layer.style.translate).toBe("");

    const shut = setup();
    shut.layer.dataset.open = "false";
    shut.drag(150, 600);
    expect(shut.onClose.calls).toBe(0);
    expect(shut.layer.style.translate).toBe("");
  });

  it("stopping hands the layer back to its stylesheet", () => {
    const { layer, stop, move } = setup();
    layer.dispatchEvent(touch("touchstart", [finger(100)]));
    move(160, 100);
    stop();
    expect(layer.style.translate).toBe("");
    expect(layer.style.transition).toBe("");
  });
});

describe("which layers drag", () => {
  const kit = readFileSync(`${APP}/src/components/canvas/kit.tsx`, "utf8");
  const amount = readFileSync(`${APP}/src/components/kitchen/amount-sheet-ui.tsx`, "utf8");
  const body = (src: string, name: string) => src.slice(src.indexOf(`export function ${name}(`), src.indexOf("\n}\n", src.indexOf(`export function ${name}(`)));

  it.each([
    ["CanvasSheet", body(kit, "CanvasSheet")],
    ["CanvasPanel", body(kit, "CanvasPanel")],
    ["AmountSheet", body(amount, "AmountSheet")],
  ])("%s drags to close on the phone only, its veil fading", (_name, src) => {
    expect(src).toContain("useDragToClose(ref, veil, !desk, onClose)");
    expect(src).toContain('<div ref={veil} aria-hidden="true"');
  });
});
