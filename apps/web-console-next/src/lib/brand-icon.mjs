// Cookpool's app icon (cookpool-shared-kitchen KS-17): the Shared Kitchen brand — the white
// lucide chef's hat on the emerald rounded tile, as in the prototype's header and the KS splash.
// One drawing, three uses: the rounded "any" icon, the full-bleed square for iOS and Android's
// maskable icon (the hat kept inside the 80% safe zone), and the splash screens (the tile on the
// KS canvas colours: light #D5E3DC, dark #0D131A).
// Plain JavaScript so scripts/gen-brand.mjs can render it; dependency-free.

export const BRAND = Object.freeze({
  tile: "#059669", // emerald-600
  tileTop: "#10B981", // emerald-500
  hat: "#FFFFFF",
  groundLight: "#D5E3DC", // the KS canvas top (.cookpool-canvas)
  groundDark: "#0D131A",
});

/** lucide's chef-hat (24 box), white strokes, scaled about the centre (the maskable icon uses less). */
function hat(k) {
  const s = 22 * k;
  const t = `translate(512 512) scale(${s}) translate(-12 -12.5)`;
  return `<g transform="${t}" fill="none" stroke="${BRAND.hat}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/>
    <path d="M6 17h12"/>
  </g>`;
}

/** The icon as SVG. `rounded`: the "any" icon's rounded tile (iOS and Android round the others themselves). */
export function brandSvg({ rounded = false, safe = false } = {}) {
  const c = BRAND;
  const r = rounded ? 228 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.tileTop}"/><stop offset="1" stop-color="${c.tile}"/></linearGradient></defs>
  <rect width="1024" height="1024" rx="${r}" fill="url(#g)"/>
  ${hat(safe ? 0.8 : 1)}
</svg>`;
}
