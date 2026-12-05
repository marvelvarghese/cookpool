import * as React from "react";
import { cwd } from "node:process";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { SplashSurface } from "@web-console-next/components/kitchen/splash-ui";
import { buildManifest } from "@web-console-next/lib/manifest";

const APP = `${cwd()}/../../apps/web-console-next`;
const read = (p: string) => readFileSync(`${APP}/${p}`, "utf8");

describe("KS-14 splash", () => {
  it("is the Shared Kitchen brand: canvas, emerald tile, Plus Jakarta wordmark", () => {
    const html = renderToStaticMarkup(React.createElement(SplashSurface));
    expect(html).toContain("cookpool-canvas");
    expect(html).toContain("font-ks");
    expect(html).toContain("bg-emerald-600");
    expect(html).toContain("font-ks-display");
    expect(html).toContain(">Cookpool<");
    expect(html).not.toContain("/icons/icon.svg");
    expect(html).not.toContain("bg-background");
  });

  it("is static and only fades: no breathing or scaling", () => {
    const loading = renderToStaticMarkup(React.createElement(SplashSurface));
    const exiting = renderToStaticMarkup(React.createElement(SplashSurface, { exiting: true }));
    expect(loading).not.toContain("animate-");
    expect(loading + exiting).not.toMatch(/scale-/);
    expect(exiting).toContain("opacity-0");
  });

  it("aligns the PWA manifest colours with the KS canvas", () => {
    const m = buildManifest("cookpool") as { theme_color: string; background_color: string };
    expect(m.theme_color).toBe("#D5E3DC");
    expect(m.background_color).toBe("#D5E3DC");
  });
});

describe("KS-14 frame never moves the page", () => {
  const layout = read("src/app/(kitchen)/layout.tsx");
  it("has no pull-to-refresh or edge-swipe back translating <main>", () => {
    expect(layout).not.toContain("<PullToRefresh");
    expect(layout).not.toContain("<EdgeSwipeBack");
    expect(layout).not.toContain("<TabSwipe");
    expect(layout).not.toContain("<PageTransitions");
  });

  it("the session bar is in KS styling, not the old cook palette", () => {
    const ui = read("src/components/kitchen/cook-session-ui.tsx");
    const card = ui.slice(ui.indexOf("export function SessionBarCard"));
    expect(card).toContain('data-ks="session-bar"');
    expect(card.slice(0, card.indexOf("\n}\n"))).not.toContain("cp-cook");
  });
});
