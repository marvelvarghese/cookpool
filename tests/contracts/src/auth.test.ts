import * as contracts from "@saas/contracts";
import { SPLITECO_PROVIDER_ID, type SplitecoCallbackError } from "@saas/contracts";

describe("contracts: sign-in is SplitEco's (cookpool-on-spliteco SX-3)", () => {
  it("names one provider, spliteco", () => {
    expect(SPLITECO_PROVIDER_ID).toBe("spliteco");
  });

  it("no longer carries the email-code sign-in contract", () => {
    const names = Object.keys(contracts);
    for (const gone of ["LOGIN_CODE_MAX_ATTEMPTS", "LOGIN_CODES_PER_WINDOW", "LOGIN_CODE_WINDOW_SECONDS", "AUTH_ERROR_REASONS", "PASSKEY_ERROR_REASONS"]) {
      expect(names).not.toContain(gone);
    }
  });

  it("types the callback's error reasons", () => {
    const reasons: SplitecoCallbackError[] = ["access_denied", "id_token_invalid", "email_required"];
    expect(reasons).toHaveLength(3);
  });
});
