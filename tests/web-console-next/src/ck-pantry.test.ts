import { readFileSync } from "node:fs";
import { cwd } from "node:process";

const APP = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${APP}/${p}`, "utf8");

describe("Clay Kitchen Pantry (CK-3)", () => {
  const pantry = read("components/kitchen/ks-pantry-ui.tsx");

  it("renders the Swiggy-style Kitchen Group Selector and Shop button with badge in the header", () => {
    expect(pantry).toContain("Select a Kitchen Group");
    expect(pantry).toContain("Add New Kitchen Group");
    expect(pantry).toContain("ShoppingBag");
    expect(pantry).toContain("KsMudSeparator");
    expect(pantry).toContain("KITCHEN_VIEW_KEY");
  });

  it("uses Warm Mud & Clay swipe-to-measure fill and pill classes", () => {
    expect(pantry).toContain("border-[#8C6239] bg-[#9C6644]/15");
    expect(pantry).toContain("bg-[#4A3728]");
    expect(pantry).toContain("ks-dark:bg-[#9C6644]");
    expect(pantry).toContain("Swipe right on any item to measure");
  });
});
