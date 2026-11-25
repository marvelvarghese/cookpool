// Cookpool's app icon (after cookpool-canvas): the canvas's food-icon style — filled, two-tone,
// no outlines — at app-icon size. A cream pot with a turmeric rim and a paprika band, steam
// rising, on the Tamarind brown tile. One drawing, three uses: the rounded "any" icon, the
// full-bleed square for iOS and Android's maskable icon (the pot kept inside the 80% safe zone),
// and the splash screens (light: the brown tile on cream; dark: the same tile on black).
// Plain JavaScript so scripts/gen-brand.mjs can render it; dependency-free.

export const BRAND = Object.freeze({
  tile: "#8A4B2A",
  tileTop: "#9C5A36",
  cream: "#FBF6F0",
  turmeric: "#F2B544",
  paprika: "#E0582C",
  shade: "#E9DCCD",
});

/** The pot and its steam, in a 1024 box, scaled by `k` about the centre (the maskable icon uses less). */
function pot(k) {
  const c = BRAND;
  const t = `translate(512 512) scale(${k}) translate(-512 -496)`;
  return `<g transform="${t}">
    <g fill="none" stroke="${c.cream}" stroke-width="30" stroke-linecap="round" opacity=".8">
      <path d="M404 250c-24 26 24 46 0 72s24 46 0 72"/>
      <path d="M512 214c-28 30 28 54 0 84s28 54 0 84"/>
      <path d="M620 250c-24 26 24 46 0 72s24 46 0 72"/>
    </g>
    <rect x="196" y="452" width="70" height="56" rx="28" fill="${c.turmeric}"/>
    <rect x="758" y="452" width="70" height="56" rx="28" fill="${c.turmeric}"/>
    <path d="M262 470h500v196c0 62-50 112-112 112H374c-62 0-112-50-112-112z" fill="${c.cream}"/>
    <path d="M262 470h500v40H262z" fill="${c.shade}"/>
    <rect x="262" y="590" width="500" height="54" fill="${c.paprika}"/>
    <rect x="228" y="418" width="568" height="66" rx="33" fill="${c.turmeric}"/>
  </g>`;
}

/** The icon as SVG. `rounded`: the "any" icon's rounded tile (iOS and Android round the others themselves). */
export function brandSvg({ rounded = false, safe = false } = {}) {
  const c = BRAND;
  const r = rounded ? 228 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.tileTop}"/><stop offset="1" stop-color="${c.tile}"/></linearGradient></defs>
  <rect width="1024" height="1024" rx="${r}" fill="url(#g)"/>
  ${pot(safe ? 0.78 : 1)}
</svg>`;
}
