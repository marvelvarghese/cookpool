import { homeMoney } from "@web-console-next/components/kitchen/home";
import {
  SEE_ALL_AFTER,
  balancePill,
  cookNowTag,
  firstThree,
  groupsCookedMeta,
  homeShowsResume,
  resumeMeta,
} from "@web-console-next/components/kitchen/new-home-look";

// cookpool-revamp RV-3 (the canvas's HomeRevamp, RvPantry, RvItem): the
// revamped Home, Pantry and Item say less — a signed balance pill, one line
// under each row, three rows then See all, and a Use soon strip of three.

describe("three, then See all", () => {
  it("shows three and offers See all N, or every row and Show less", () => {
    const rows = [1, 2, 3, 4, 5];
    expect(SEE_ALL_AFTER).toBe(3);
    expect(firstThree(rows, false)).toEqual({ rows: [1, 2, 3], more: true, label: "See all 5" });
    expect(firstThree(rows, true)).toEqual({ rows, more: true, label: "Show less" });
  });

  it("offers nothing with three or fewer", () => {
    expect(firstThree([1, 2, 3], false)).toEqual({ rows: [1, 2, 3], more: false, label: "See all 3" });
  });
});

describe("the balance pill", () => {
  const groups = [{ currency: "INR" }] as Parameters<typeof homeMoney>[0]["groups"];
  const total = (netMinor: number) => ({ currency: "INR", netMinor, owedToYouMinor: Math.max(netMinor, 0), youOweMinor: Math.max(-netMinor, 0) });

  it("is +₹ for money back and − for money you owe, named in full", () => {
    expect(balancePill(homeMoney({ groups, totals: [total(6250)] }))).toEqual({
      text: "+₹62.50",
      label: "You get back ₹62.50",
      tone: "owed",
    });
    expect(balancePill(homeMoney({ groups, totals: [total(-2500)] }))).toMatchObject({ text: "−₹25", tone: "owe" });
  });

  it("is gone while settled up, in no group, or before it is read", () => {
    expect(balancePill(homeMoney({ groups, totals: [total(0)] }))).toBeNull();
    expect(balancePill(homeMoney({ groups: [], totals: [] }))).toBeNull();
    expect(balancePill(null)).toBeNull();
  });
});

describe("the resume strip", () => {
  it("drops the bar's Cooking · from its second line", () => {
    expect(resumeMeta("Cooking · 12 min · 3 of 7 in")).toBe("12 min · 3 of 7 in");
  });

  it("is Home's, so the floating bar stays off /home only", () => {
    expect(homeShowsResume("/home")).toBe(true);
    expect(homeShowsResume("/home/")).toBe(true);
    expect(homeShowsResume("/pantry")).toBe(false);
    expect(homeShowsResume(null)).toBe(false);
  });
});

describe("Cook now's tag and Your groups cooked", () => {
  const match = (missing: number, missingNames: string[]) => ({ match: { missing, missingNames, lines: 4 } }) as unknown as Parameters<typeof cookNowTag>[0];

  it("says Have all, Need yogurt, or Need 2", () => {
    expect(cookNowTag(match(0, []))).toEqual({ text: "Have all", tone: "have" });
    expect(cookNowTag(match(1, ["Yogurt"]))).toEqual({ text: "Need yogurt", tone: "need" });
    expect(cookNowTag(match(2, ["Yogurt", "Ginger"]))).toEqual({ text: "Need 2", tone: "need" });
  });

  it("puts one line under a dish: who cooked and what you had", () => {
    const card = { groupName: "Flat 4B", when: "3 h ago", each: "₹31.20", youHad: "1½" };
    expect(groupsCookedMeta(card, "Anu")).toBe("Anu · you had 1½ · ₹31.20 each");
    expect(groupsCookedMeta({ ...card, youHad: "₹40.00" }, "Anu")).toBe("Anu · you had ₹40.00");
    expect(groupsCookedMeta({ ...card, youHad: "0" }, "You")).toBe("You · Flat 4B · 3 h ago");
  });
});
