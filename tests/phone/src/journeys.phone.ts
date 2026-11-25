/**
 * cookpool-native NV-2: the five journeys, on each phone.
 *
 * They stop short of saving: the harness runs against stage after every merge
 * and must not fill the test account with bills and logs. What they measure
 * is the part a hand feels: launching, switching, opening a sheet, typing.
 */
import { expect, test, type Page } from "@playwright/test";
import { dataPainted, prepare, record, reset, slowDown, token } from "./phone";

const SETTLE = 700; // the longest canvas motion (550 ms) and a little

let throttled = false;
test.beforeEach(async ({ context, page, browserName }) => {
  await prepare(context);
  throttled = await slowDown(page, browserName);
});

const needsSession = (): void => {
  test.skip(!token(), "PHONE_TOKEN is not set: signed-in journeys need the stage test account");
};

async function openSignedIn(page: Page, path: string): Promise<number> {
  const t0 = Date.now();
  await page.goto(path, { waitUntil: "commit" });
  const painted = await dataPainted(page);
  expect(new URL(page.url()).pathname, "PHONE_TOKEN was refused: the app sent us to /login").not.toMatch(/^\/login/);
  return Math.min(painted, Date.now() - t0);
}

test("launch: cold, then warm", async ({ page }, info) => {
  if (!token()) {
    const t0 = Date.now();
    await page.goto("/login", { waitUntil: "commit" });
    await page.locator("main, form").first().waitFor({ state: "visible" });
    const ms = Date.now() - t0;
    await record(page, info, { journey: "cold-open-signed-out", throttled, ms, paintedMs: ms, note: "no PHONE_TOKEN" });
    return;
  }
  const cold = await openSignedIn(page, "/home");
  await record(page, info, { journey: "cold-launch", throttled, ms: cold, paintedMs: cold });

  // Warm: the service worker has taken over and the caches are filled; a new
  // document is what reopening the installed app is.
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(1_500);
  const warm = await openSignedIn(page, "/home");
  await record(page, info, { journey: "warm-launch", throttled, ms: warm, paintedMs: warm });
});

test("switch every tab", async ({ page }, info) => {
  needsSession();
  await openSignedIn(page, "/home");
  await page.waitForTimeout(SETTLE);
  await reset(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  const t0 = Date.now();
  for (const name of ["Kitchen", "Money", "You", "Home"]) {
    const tab = nav.getByRole("link", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-current", "page");
    await dataPainted(page);
    await page.waitForTimeout(SETTLE);
  }
  await record(page, info, { journey: "tab-switch", throttled, ms: Date.now() - t0 });
});

test("Kitchen: pick an item, the amount sheet", async ({ page }, info) => {
  needsSession();
  await openSignedIn(page, "/pantry");
  const tile = page.locator('ul[aria-label="Items"] button').first();
  test.skip((await tile.count()) === 0, "the test account's kitchen has no items to pick");
  await page.waitForTimeout(SETTLE);
  await reset(page);
  const t0 = Date.now();
  await tile.click();
  await page.locator('[role="dialog"][data-open="true"]').first().waitFor({ state: "visible" });
  await page.waitForTimeout(SETTLE);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(SETTLE);
  await record(page, info, { journey: "kitchen-pick", throttled, ms: Date.now() - t0 });
});

test("Paid a bill: open it and type", async ({ page }, info) => {
  needsSession();
  await openSignedIn(page, "/home");
  await page.waitForTimeout(SETTLE);
  await reset(page);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByRole("menuitem", { name: "Paid a bill" }).click();
  await expect(page.getByRole("heading", { name: "Paid a bill" })).toBeVisible();
  const amount = page.getByLabel("Amount");
  await amount.click();
  await amount.pressSequentially("240", { delay: 80 });
  await page.getByLabel("What was it for").click();
  await page.getByLabel("What was it for").pressSequentially("Groceries", { delay: 60 });
  await expect(amount).toBeInViewport();
  await page.waitForTimeout(SETTLE);
  await record(page, info, { journey: "paid-a-bill", throttled, ms: Date.now() - t0, note: "not saved" });
});

test("open a dish that is up for grabs", async ({ page }, info) => {
  needsSession();
  await openSignedIn(page, "/home");
  const dish = page.locator('section[aria-labelledby="up-for-grabs"] a').first();
  test.skip((await dish.count()) === 0, "nothing is up for grabs for the test account");
  await page.waitForTimeout(SETTLE);
  await reset(page);
  const t0 = Date.now();
  await dish.click();
  await page.waitForURL(/\/dish/);
  await dataPainted(page);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(SETTLE);
  await record(page, info, { journey: "open-dish", throttled, ms: Date.now() - t0 });
});
