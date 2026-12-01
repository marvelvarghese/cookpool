import * as React from "react";
import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { renderToStaticMarkup } from "react-dom/server";
// The context `usePathname()` reads, so the tab bar can be rendered on a page.
import { PathnameContext } from "@web-console-next/../node_modules/next/dist/shared/lib/hooks-client-context.shared-runtime.js";
import { KitchenTabBar } from "@web-console-next/components/kitchen/tab-bar";
import { K_BUTTON, K_BUTTON_QUIET, K_CARD, K_ROWS, K_SECTION, K_TITLE } from "@web-console-next/components/kitchen/kit";

// cookpool-revamp RV-2 (design §1–3): the new look's foundation — the tokens in
// light and dark, Outfit, the weight cap, the card and the floating tab bar.

const APP = `${cwd()}/../../apps/web-console-next`;
const css = readFileSync(`${APP}/src/styles/globals.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The custom properties declared in the first rule whose selector is exactly `selector`. */
function vars(selector: string): Record<string, string> {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.trim().replace(/\s+/g, " ") === selector);
  if (!rule) throw new Error(`no rule ${selector}`);
  return Object.fromEntries([...rule[2]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

/** "H S% L%" to "#RRGGBB". */
function hex(hsl: string): string {
  const [h, s, l] = hsl.replace(/%/g, "").split(/\s+/).map(Number) as [number, number, number];
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255);
  };
  return `#${[f(0), f(8), f(4)].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Each channel within 1 of the design's hex (the HSL is written to one decimal). */
function near(actual: string, want: string): boolean {
  const ch = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [a, b] = [ch(actual), ch(want)];
  return a.every((v, i) => Math.abs(v - b[i]!) <= 1);
}

function expectColours(tokens: Record<string, string>, table: Record<string, string>) {
  for (const [name, want] of Object.entries(table)) {
    const value = tokens[name];
    expect([name, value !== undefined && near(hex(value), want) ? want : `${value ? hex(value) : "missing"}`]).toEqual([name, want]);
  }
}

describe("the tokens (design §1)", () => {
  const light = vars(".cookpool");
  // KC-9: the dark palette is written once more for a pinned Dark; that copy is a plain rule this reads.
  const dark = vars('html[data-look="dark"] .cookpool.cookpool-new, html[data-look="dark"] .cookpool-new .cookpool');

  it("carry the design table's light values, the old cp-* names included", () => {
    expectColours(light, {
      background: "#FBF6F0",
      card: "#FFFFFF",
      foreground: "#2B1D14",
      "muted-foreground": "#7A6A5F",
      primary: "#8A4B2A",
      "primary-foreground": "#FFFFFF",
      "cp-card": "#FFFFFF",
      "cp-line": "#F2E8DE",
      "cp-accent-text": "#6E3A20",
      "cp-accent-tint": "#F5E6DA",
      "cp-herb-tint": "#F5E6DA",
      "cp-on-accent": "#FFFFFF",
      "cp-owed": "#2F7D57",
      "cp-owed-tint": "#E4F1E8",
      "cp-owe": "#B83A2E",
      "cp-expired": "#B83A2E",
      "cp-expired-tint": "#FADFDA",
      "cp-nav-bg": "#FFFFFF",
      "cp-cook": "#8A4B2A",
      "cp-cook-bg": "#FFFFFF",
    });
    expect(light["cp-shadow-card"]).toBe("0 1px 2px rgba(23, 32, 27, 0.06), 0 4px 14px rgba(23, 32, 27, 0.06)");
  });

  it("carry the dark values: black with Tamarind's light brown (TM-2), money back in green, money owed in coral", () => {
    expectColours(dark, {
      background: "#000000",
      card: "#141414",
      foreground: "#F5F5F5",
      "muted-foreground": "#A3A3A3",
      primary: "#E0A47E",
      "primary-foreground": "#000000",
      "cp-card": "#141414",
      "cp-line": "#262626",
      "cp-accent-text": "#EBC0A0",
      "cp-accent-tint": "#2E1F16",
      "cp-on-accent": "#000000",
      "cp-owed": "#6BCB9A",
      "cp-owed-tint": "#13281D",
      "cp-owe": "#F59E8B",
      "cp-expired": "#FCA5A5",
      "cp-expired-tint": "#3A1A1A",
      "cp-nav-bg": "#141414",
      "cp-cook": "#E0A47E",
      "cp-tomato": "#E0A47E",
    });
    expect(dark["cp-shadow-card"]).toBe("none");
    // TM-2: Tamarind's accent passes 4.5:1 on the black ground.
    expect(hex(dark.primary!)).toBe("#E0A47E");
  });

  it("puts dark under prefers-color-scheme, for the new frame only", () => {
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*html:not\(\[data-look="light"\]\) \.cookpool\.cookpool-new,\s*html:not\(\[data-look="light"\]\) \.cookpool-new \.cookpool \{/);
    // KC-9: Dark pinned in You's Appearance.
    expect(css).toMatch(/html\[data-look="dark"\] \.cookpool\.cookpool-new,\s*html\[data-look="dark"\] \.cookpool-new \.cookpool \{/);
  });

  it("caps every heavier weight at 500 in kitchen screens", () => {
    const cap = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.includes(".cookpool .font-bold"));
    expect(cap?.[1]).toMatch(/\.cookpool \.font-semibold/);
    expect(cap?.[1]).toMatch(/\.cookpool \.font-extrabold/);
    expect(cap?.[2]).toContain("font-weight: 500");
  });
});

describe("one font (MY-24)", () => {
  it("is Plus Jakarta Sans, self-hosted through next/font/local as --font-jakarta on <html>", () => {
    const font = readFileSync(`${APP}/src/lib/font.ts`, "utf8");
    expect(font).toContain('from "next/font/local"');
    expect(font).toContain("@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2");
    expect(font).toContain('variable: "--font-jakarta"');
    expect(font).toContain('display: "swap"');
    expect(font).toContain('adjustFontFallback: "Arial"');
    expect(font).toContain('weight: "200 800"');
    expect(readFileSync(`${APP}/src/app/layout.tsx`, "utf8")).toContain("className={plusJakartaSans.variable}");
    const css = readFileSync(`${APP}/src/styles/globals.css`, "utf8");
    // The root and the kitchen share the one `--font-sans`; the kitchen no longer sets its own.
    expect(css).toContain("--font-sans: var(--font-jakarta), system-ui");
    expect(css).not.toContain("--font-cookpool");
    expect(css).not.toMatch(/"Inter"/);
    expect(css).toMatch(/html,\s*body \{[^}]*font-family: var\(--font-sans\)[^}]*font-variant-numeric: tabular-nums/);
    // Outfit is gone from the kitchen theme and the package list.
    expect(readFileSync(`${APP}/src/components/kitchen/theme.ts`, "utf8")).not.toMatch(/outfit|localFont/i);
    const pkg = JSON.parse(readFileSync(`${APP}/package.json`, "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@fontsource-variable/plus-jakarta-sans"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies["@fontsource-variable/outfit"]).toBeUndefined();
  });
});

describe("the kit (design §3)", () => {
  it("has borderless cards with the soft shadow and radius 22, and rows split by the line", () => {
    expect(K_CARD).toBe("rounded-cp-card bg-card text-card-foreground shadow-cp-card");
    expect(K_CARD).not.toMatch(/\bborder\b/);
    expect(K_ROWS).toContain("divide-cp-line");
  });

  it("sizes titles instead of bolding them, and keeps buttons at 44px and Medium", () => {
    expect(K_TITLE).toContain("text-[26px]");
    expect(K_SECTION).toContain("text-[17px]");
    for (const c of [K_TITLE, K_SECTION, K_BUTTON, K_BUTTON_QUIET]) {
      expect(c).toContain("font-medium");
      expect(c).not.toMatch(/font-(semibold|bold|extrabold)/);
    }
    expect(K_BUTTON).toContain("h-11");
    expect(K_BUTTON_QUIET).toContain("bg-cp-accent-tint text-cp-accent-text");
  });
});

describe("the floating tab bar (design §3)", () => {
  const bar = (path: string, frame: boolean) =>
    renderToStaticMarkup(
      React.createElement(PathnameContext.Provider, { value: path }, React.createElement(KitchenTabBar, { onAdd: () => undefined, addOpen: false, newFrame: frame })),
    );

  it("floats white 12px from the left and `--cp-bar-bottom` from the bottom, radius 24, with the + beside it on the right (TM-4)", () => {
    const html = bar("/home", true);
    const nav = html.match(/<nav[^>]*>/)![0];
    expect(nav).toContain("left-3");
    expect(nav).toContain("right-[calc(12px+var(--cp-bar-h)+8px)]");
    expect(nav).toContain("bottom-[var(--cp-bar-bottom)]");
    expect(nav).toContain("h-[var(--cp-bar-h)]");
    expect(nav).toContain("rounded-[22px]");
    expect(nav).toContain("bg-cp-nav-bg");
    const plus = html.match(/<button[^>]*data-plus=""[^>]*>/)![0];
    expect(plus).toContain('aria-label="Add"');
    expect(plus).toContain('aria-expanded="false"');
    expect(plus).toContain("right-3");
  });

  it("stretches the current tab into a labelled pill; the others are icons alone", () => {
    const html = bar("/pantry/me:itm_1", true);
    const tabs = [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0]).filter((a) => !a.includes('role="menuitem"'));
    expect(tabs).toHaveLength(4);
    const current = tabs.filter((a) => a.includes('aria-current="page"'));
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/pantry"');
    expect(current[0]).toContain("bg-cp-accent-tint text-primary");
    for (const a of tabs.filter((t) => !t.includes("aria-current"))) expect(a).toContain("text-cp-nav-ink");
    expect((html.match(/flex-grow:2\.3/g) ?? []).length).toBe(1);
  });

  it("keeps the + menu's three ways in hidden and out of the tab order until the + opens it", () => {
    const html = bar("/home", true);
    const menu = html.match(/<div[^>]*id="plus-menu"[^>]*>/)![0];
    expect(menu).toContain('role="menu"');
    expect(menu).toContain('aria-hidden="true"');
    const items = [...html.matchAll(/role="menuitem"[^>]*>/g)];
    expect(items).toHaveLength(3);
    expect(html.match(/role="menuitem"[^>]*tabindex="-1"|tabindex="-1"[^>]*role="menuitem"/g)?.length).toBe(3);
    for (const word of ["Cooked", "Used", "Bought"]) expect(html).toContain(word);
    expect(html).not.toContain("Paid a bill");
  });

  it("leaves today's frame on its own bar", () => {
    const html = bar("/home", false);
    expect(html).not.toContain("bg-cp-nav-bg");
    expect(html).toContain("inset-x-0 bottom-0");
  });
});
