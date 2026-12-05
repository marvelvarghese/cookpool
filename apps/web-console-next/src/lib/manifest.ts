/**
 * Cookpool's web app manifest (CP-5, icons since CP-23), as data: what makes
 * the app installable to a phone's home screen — its name, Home as the start
 * page, `display: standalone`, the kitchen palette, and the pot mark at 192
 * and 512 pixels plus a maskable one (the icons are in `public/icons/`, made
 * by `scripts/gen-icons.mjs`). The route `/manifest.webmanifest` serves it
 * per request, named for the product the console is deployed as.
 *
 * PW-2 (cookpool-app design §2) adds what makes it worth installing:
 * `shortcuts` (long-press the icon: Log a use, Bought food, Cook, each with
 * its + Add tile's icon), `screenshots` (two phone screens, so Android's
 * install sheet shows the app), and iPhone splash screens, which iOS takes
 * from links in the page instead (`APPLE_SPLASH_SCREENS`). The `id` stays
 * `/home`, so existing installs keep working.
 * Dependency-free, so it is unit-testable.
 */

import { splashLinks } from "./splash-screens.mjs";

export interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: "any" | "maskable";
}

/** The icons, by the path the console serves them at. */
export const MANIFEST_ICONS: readonly ManifestIcon[] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
];

/** The home-screen icon iOS uses (it ignores the manifest's). */
export const APPLE_TOUCH_ICON = "/icons/apple-touch-icon.png";

/**
 * iPhone splash screens (PW-2): one `apple-touch-startup-image` link per
 * iPhone screen, `{ url, media }` as Next's `appleWebApp.startupImage` takes
 * them. The table and why these sizes: `splash-screens.mjs`.
 */
export const APPLE_SPLASH_SCREENS: readonly { url: string; media: string }[] = splashLinks();

export interface ShortcutIcon {
  src: string;
  sizes: string;
  type: string;
  /** Drawn full-bleed with the glyph inside the safe zone, so it works either way. */
  purpose: "any maskable";
}

export interface ManifestShortcut {
  name: string;
  url: string;
  icons: ShortcutIcon[];
}

const shortcutIcon = (name: string): ShortcutIcon => ({
  src: `/icons/shortcut-${name}-96.png`,
  sizes: "96x96",
  type: "image/png",
  purpose: "any maskable",
});

/**
 * Long-press the home-screen icon (Android; desktop Chrome's app menu; cookpool-recipes RC-2, design §1.2): the two
 * things people do most from the home screen — "What did you use?" and
 * "Start cooking" (today's cook screen until RC-6's session). Bought is on
 * Pantry's top, so it is not a shortcut any more.
 */
export const NEW_FRAME_SHORTCUTS: readonly ManifestShortcut[] = [
  { name: "What did you use?", url: "/use", icons: [shortcutIcon("use")] },
  { name: "Start cooking", url: "/cook", icons: [shortcutIcon("cook")] },
];

export interface ManifestScreenshot {
  src: string;
  sizes: string;
  type: string;
  form_factor: "narrow" | "wide";
  label: string;
}

/**
 * Two phone screens (390×844 at 1.5x, from the mock-harness build), for the
 * richer install sheet Android shows when a manifest has a description and
 * narrow screenshots. In `public/screenshots/`.
 */
export const MANIFEST_SCREENSHOTS: readonly ManifestScreenshot[] = [
  { src: "/screenshots/home.png", sizes: "585x1266", type: "image/png", form_factor: "narrow", label: "Home: your money, your usuals and what needs you" },
  { src: "/screenshots/pantry.png", sizes: "585x1266", type: "image/png", form_factor: "narrow", label: "Kitchen: what you have and what to use soon" },
];

/** KS-14: the Shared Kitchen canvas's top (`.cookpool-canvas`), so the status bar meets the screen's strip. */
export const THEME_COLOR = "#D5E3DC";
/** KS-14: the same KS canvas top: what Android paints its splash with, behind the icon. */
export const BACKGROUND_COLOR = "#D5E3DC";

/** "cookpool" → "Cookpool": the product name as an app's home-screen label. */
export function appName(productName: string): string {
  return productName.charAt(0).toUpperCase() + productName.slice(1);
}

/** The manifest. Its `id` stays `/home` (installed apps keep their identity); it opens on the Pantry. */
export function buildManifest(productName: string) {
  const name = appName(productName);
  const shortcuts = NEW_FRAME_SHORTCUTS;
  return {
    id: "/home",
    name,
    short_name: name,
    description: "Cook together, share a pantry, and split what it costs.",
    lang: "en",
    start_url: "/pantry",
    scope: "/",
    display: "standalone",
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    orientation: "portrait-primary",
    categories: ["food", "lifestyle"],
    icons: MANIFEST_ICONS.map((icon) => ({ ...icon })),
    shortcuts: shortcuts.map((s) => ({ ...s, icons: s.icons.map((icon) => ({ ...icon })) })),
    screenshots: MANIFEST_SCREENSHOTS.map((shot) => ({ ...shot })),
  };
}
