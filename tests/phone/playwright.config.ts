import { defineConfig, devices } from "@playwright/test";

/**
 * cookpool-native NV-2: the phone harness. It drives a DEPLOYED Cookpool
 * (stage by default) on two phones and records what a hand would feel: how
 * long a launch takes to paint data, how long a tap takes to answer, and the
 * longest frame while things move. One worker, no retries: timings from
 * parallel or retried runs aren't comparable.
 *
 * PHONE_BASE_URL  the app (default https://stage.cookpool.store)
 * PHONE_TOKEN     a stage test account's session token; without it only the
 *                 signed-out journey runs and the rest are skipped, saying so.
 */
export default defineConfig({
  testDir: "./src",
  testMatch: /.*\.phone\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  use: {
    baseURL: process.env.PHONE_BASE_URL || "https://stage.cookpool.store",
    trace: "on",
    video: "off",
    serviceWorkers: "allow",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  },
  projects: [
    // Safari's engine on an iPhone 15 screen. WebKit has no CPU or network
    // throttling in Playwright, so its numbers are a fast machine's.
    { name: "iphone", use: { ...devices["iPhone 15"], browserName: "webkit" } },
    // Chrome on a Pixel 7, slowed to a mid phone on 4G (src/phone.ts).
    { name: "pixel", use: { ...devices["Pixel 7"], browserName: "chromium" } },
  ],
});
