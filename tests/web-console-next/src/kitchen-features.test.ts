import { browserAppConfig } from "@web-console-next/lib/app-config";
import { frameRedirect, newFrame, newFrameFor } from "@web-console-next/lib/features";

// cookpool-recipes RC-2 (design §1.1): stage first. The new frame is on
// wherever the app is not prod, read at runtime from the environment the
// page's host names (one build serves every environment).

describe("newFrame(): unified SplitEco frame across all environments (TSK-5)", () => {
  const onHost = (host: string) => newFrame(browserAppConfig(host));

  it("is on for prod as well as stage, dev, and local hosts", () => {
    expect(onHost("cookpool.store")).toBe(true);
    expect(onHost("cookpool-web-console-next-prod.cookpool.workers.dev")).toBe(true);
    expect(onHost("stage.cookpool.store")).toBe(true);
    expect(onHost("cookpool-web-console-next-stage.cookpool.workers.dev")).toBe(true);
    expect(onHost("cookpool-web-console-next.cookpool.workers.dev")).toBe(true);
    expect(onHost("localhost:3001")).toBe(true);
    expect(onHost("127.0.0.1:3001")).toBe(true);
  });

  it("returns true for every environment", () => {
    expect(newFrameFor("prod")).toBe(true);
    expect(newFrameFor("stage")).toBe(true);
    expect(newFrameFor("dev")).toBe(true);
    expect(newFrameFor(undefined)).toBe(true);
    expect(newFrameFor(null)).toBe(true);
  });
});

describe("pages that exist only in the new frame", () => {
  it("send a prod visitor away: settings to You (Money is gone, SX-2)", () => {
    expect(frameRedirect("/money", false)).toBeNull();
    expect(frameRedirect("/you/settings", false)).toBe("/you");
  });

  it("stay put in the new frame, and every other page stays put in both", () => {
    expect(frameRedirect("/money", true)).toBeNull();
    expect(frameRedirect("/you/settings", true)).toBeNull();
    for (const page of ["/home", "/you", "/people/:subjectId", "/cook"]) {
      expect(frameRedirect(page, false)).toBeNull();
      expect(frameRedirect(page, true)).toBeNull();
    }
  });
});
