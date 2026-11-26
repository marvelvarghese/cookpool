import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { STATIC_PAGES, htmlFile, redirectRules } from "@web-console-next/lib/static-pages.mjs";

// cookpool-native NV-6: stable React and the current Next 15 patch, on the
// OpenNext release that supports it, with no release candidate left in the
// workspace. OpenNext 1.20 asks for exact asset matching (html_handling
// "none"), so every page is served as its file by an explicit rule.

const ROOT = `${cwd()}/../..`;
const read = (p: string) => readFileSync(`${ROOT}/${p}`, "utf8");

describe("the runtime", () => {
  it("is stable React 19 and Next 15.5 on OpenNext 1.20", () => {
    const pkg = JSON.parse(read("apps/web-console-next/package.json")) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.dependencies.react).toMatch(/^19\.\d+\.\d+$/);
    expect(pkg.dependencies["react-dom"]).toBe(pkg.dependencies.react);
    expect(pkg.dependencies.next).toMatch(/^15\.5\.\d+$/);
    expect(pkg.dependencies["@opennextjs/cloudflare"]).toMatch(/^1\.20\.\d+$/);
    expect(pkg.devDependencies["@types/react"]).toMatch(/^19\.\d+\.\d+$/);
  });

  it("leaves no release-candidate React types in the workspace, and none in this app's lock entry", () => {
    const lock = read("pnpm-lock.yaml");
    // One @types/react for everyone (pnpm hoists one, and Next's own types find it).
    expect(lock).not.toMatch(/types-react@|types-react-dom@/);
    const app = lock.slice(lock.indexOf("  apps/web-console-next:"), lock.indexOf("\n  apps/", lock.indexOf("  apps/web-console-next:") + 10));
    expect(app).not.toContain("19.0.0-rc");
    expect(app).toContain("next:\n        specifier: 15.5.");
  });
});

describe("pages are files, by name", () => {
  it("assets match exactly, as OpenNext requires with run_worker_first", () => {
    const cfg = read("apps/web-console-next/wrangler.jsonc");
    expect(cfg).toContain('"html_handling": "none"');
    expect(cfg).toContain('"run_worker_first": ["/api/*"]');
  });

  it("every page has one rule, to its own .html, exact pages before dynamic ones", () => {
    const rules = redirectRules();
    expect(rules).toHaveLength(STATIC_PAGES.length);
    for (const p of STATIC_PAGES) expect(rules).toContain(`${p} ${htmlFile(p)} 200`);
    const firstDynamic = rules.findIndex((r) => r.includes(":"));
    expect(rules.slice(firstDynamic).every((r) => r.includes(":"))).toBe(true);
  });
});
