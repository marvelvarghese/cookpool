import { BRAND, brandSvg } from "@web-console-next/lib/brand-icon.mjs";

describe("KS-17 brand images", () => {
  it("draws the emerald tile with the white chef's hat", () => {
    const svg = brandSvg({ rounded: true });
    expect(svg).toContain(BRAND.tile);
    expect(BRAND.tile).toBe("#059669");
    expect(svg).toContain('stroke="#FFFFFF"');
    expect(svg).toContain("M6 17h12");
    expect(svg).not.toContain("#8A4B2A");
  });

  it("splashes on the KS canvas colours", () => {
    expect(BRAND.groundLight).toBe("#D5E3DC");
    expect(BRAND.groundDark).toBe("#0D131A");
  });

  it("keeps the maskable hat smaller (safe zone)", () => {
    expect(brandSvg({ safe: true })).toContain("scale(17.6");
    expect(brandSvg()).toContain("scale(22)");
  });
});
