// Balances from SplitEco on a kitchen (cookpool-on-spliteco SX-7): the card's
// words, "Can't reach SplitEco", and where Open in SplitEco goes.

import type { KitchenBalances } from "@saas/contracts/kitchen";
import { CANT_REACH_SPLITECO, balancesCardText } from "@web-console-next/components/kitchen/balances";
import { resolveAppConfig, splitecoAppUrl } from "@web-console-next/lib/app-config";

const base: KitchenBalances = { youOwe: [], youAreOwed: [], withYou: [], people: [], splitecoUrl: "https://stage.spliteco.app/orgs/home/splits?group=grp_1" };

describe("the balances card", () => {
  it("says what you owe, and who to", () => {
    const text = balancesCardText({
      ...base,
      youOwe: [{ currency: "INR", amountMinor: 35000 }],
      withYou: [{ splitecoUserId: "sub_anu", subjectId: "usr_anu", displayName: "Anu", direction: "you_owe", currency: "INR", amountMinor: 35000 }],
    });
    expect(text.title).toBe("You owe ₹350.00");
    expect(text.tone).toBe("owe");
    expect(text.rows).toEqual([{ key: "sub_anu:INR:you_owe", label: "You owe Anu", amount: "₹350.00", tone: "owe" }]);
    expect(text.href).toBe(base.splitecoUrl);
  });

  it("says what you're owed, and settled up when nothing is", () => {
    const owed = balancesCardText({
      ...base,
      youAreOwed: [{ currency: "INR", amountMinor: 12000 }],
      withYou: [{ splitecoUserId: "sub_dev", subjectId: null, displayName: "Dev", direction: "owes_you", currency: "INR", amountMinor: 12000 }],
    });
    expect(owed.title).toBe("You're owed ₹120.00");
    expect(owed.rows[0]!.label).toBe("Dev owes you");
    expect(balancesCardText(base).title).toBe("You're settled up");
    expect(balancesCardText(base).tone).toBe("even");
  });

  it("has words for SplitEco out of reach, and no settle up", () => {
    expect(CANT_REACH_SPLITECO).toBe("Can't reach SplitEco");
    expect(JSON.stringify(balancesCardText(base))).not.toMatch(/settle up/i);
  });
});

describe("SplitEco's app per environment", () => {
  it("is stage.spliteco.app on stage and spliteco.app on prod; none without an environment", () => {
    expect(splitecoAppUrl(resolveAppConfig({ CONSOLE_DEPLOY_ENV: "stage" }))).toBe("https://stage.spliteco.app");
    expect(splitecoAppUrl(resolveAppConfig({ CONSOLE_DEPLOY_ENV: "prod" }))).toBe("https://spliteco.app");
    expect(splitecoAppUrl({ ...resolveAppConfig({}), deployEnv: undefined })).toBeNull();
  });
});
