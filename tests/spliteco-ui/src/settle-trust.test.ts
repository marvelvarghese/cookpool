import { settlementBody, type PaymentRequest } from "@saas/spliteco-ui";
import { ctaText, initialSettle, settleStep } from "@saas/spliteco-ui";

// cookpool-masala TM-14: settle on trust — Bank as a third way, and a payment recorded for others names who paid.
const base: PaymentRequest = { groupId: "org_1", fromSubjectId: "usr_anu", toSubjectId: "usr_me", amountMinor: 120_00, method: "bank" };

describe("settling on trust (TM-14)", () => {
  it("sends who paid only when it is recorded for someone else", () => {
    expect(settlementBody(base)).toEqual({ toSubjectId: "usr_me", amountMinor: 120_00, method: "bank", note: null });
    expect(settlementBody({ ...base, onBehalf: true, note: "at the market" })).toEqual({ fromSubjectId: "usr_anu", toSubjectId: "usr_me", amountMinor: 120_00, method: "bank", note: "at the market" });
  });

  it("takes Bank like Cash: pick it, then record (no UPI app)", () => {
    const picked = settleStep(initialSettle(), { type: "pick", method: "bank" }).state;
    expect(picked.method).toBe("bank");
    expect(ctaText("bank", 120_00, "Anu", "INR")).toMatch(/^Record /);
  });
});
