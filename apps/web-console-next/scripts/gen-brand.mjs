// Renders Cookpool's app icon (src/lib/brand-icon.mjs) to every file that shows it:
//   node scripts/gen-brand.mjs
// public/icons: icon-192.png, icon-512.png (rounded "any"), icon-maskable-512.png (full bleed,
// the hat inside the safe zone), apple-touch-icon.png (180, full bleed: iOS rounds it), icon.svg.
// public/splash: each iPhone screen's splash, light and dark: the emerald tile on the KS canvas colours (KS-17).
// Uses sharp, which Next already brings (its optional dependency), to rasterise the SVG.
// scripts/gen-icons.mjs keeps drawing the small glyph icons (the badge, the shortcuts).

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND, brandSvg } from "../src/lib/brand-icon.mjs";
import { IPHONE_SCREENS, SPLASH_ICON_CSS, splashFile } from "../src/lib/splash-screens.mjs";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const HERE = dirname(fileURLToPath(import.meta.url));
const ICONS = join(HERE, "..", "public", "icons");
const SPLASH = join(HERE, "..", "public", "splash");
mkdirSync(ICONS, { recursive: true });
mkdirSync(SPLASH, { recursive: true });

const render = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9, palette: true, dither: 0 }).toBuffer();
const write = (dir, name, data) => {
  writeFileSync(join(dir, name), data);
  console.log(`wrote ${dir.endsWith("splash") ? "public/splash" : "public/icons"}/${name} (${data.length} bytes)`);
};

write(ICONS, "icon-192.png", await render(brandSvg({ rounded: true }), 192));
write(ICONS, "icon-512.png", await render(brandSvg({ rounded: true }), 512));
write(ICONS, "icon-maskable-512.png", await render(brandSvg({ safe: true }), 512));
write(ICONS, "apple-touch-icon.png", await render(brandSvg(), 180));
write(ICONS, "icon.svg", Buffer.from(brandSvg({ rounded: true })));

const GROUND = { light: BRAND.groundLight, dark: BRAND.groundDark };
for (const screen of IPHONE_SCREENS) {
  for (const dark of [false, true]) {
    const { width, height, src } = splashFile(screen, dark);
    const size = Math.round(SPLASH_ICON_CSS * screen.ratio);
    const tile = await render(brandSvg({ rounded: true }), size);
    const data = await sharp({ create: { width, height, channels: 3, background: dark ? GROUND.dark : GROUND.light } })
      .composite([{ input: tile, left: Math.round((width - size) / 2), top: Math.round((height - size) / 2) }])
      .png({ compressionLevel: 9, palette: true, dither: 0 })
      .toBuffer();
    write(SPLASH, src.slice("/splash/".length), data);
  }
}
