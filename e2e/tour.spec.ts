import { expect, test, type Browser, type Page } from "@playwright/test";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// The tour points at the real controls, and doing what it says is what moves it on.
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const errors: string[] = [];
test.afterAll(() => expect(errors).toEqual([]));

async function arrive(browser: Browser, who: number, options = {}) {
  const context = await browser.newContext({ timezoneId: "UTC", ...options });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  await page.goto("/login");
  await page.getByLabel("Email").fill(NEWCOMERS[who].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "Start with my own" }).click();
  await page.getByRole("button", { name: "Guitar" }).click();
  await page.getByRole("button", { name: "Go to my Home" }).click();
  await page.waitForURL(/\/home$/);
  return page;
}

const tour = (page: Page) => page.getByRole("dialog", { name: /^Tour: / });
/** The tag says this, lies wholly on the screen, and leaves what it points at in the open. */
async function says(page: Page, words: string) {
  await expect(tour(page)).toContainText(words, { timeout: 10_000 });
  await expect(tour(page)).toBeInViewport({ ratio: 1 });
}
const cards = (page: Page) => page.getByRole("region", { name: "Getting started" });
const card = (page: Page, name: string) => cards(page).getByRole("listitem").filter({ hasText: name });
const openList = (page: Page) => page.getByRole("button", { name: /done\. Show them all$/ }).click();
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: /^(Main|Tabs)$/ }).filter({ visible: true }).getByRole("link", { name, exact: true });

for (const [device, options, who] of [["phone", PHONE, 12], ["computer", {}, 13]] as const) {
  test(`the tour is walked by doing it, and can be left and played again, on a ${device}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await arrive(browser, who, options);
    // It waits to be asked.
    await expect(cards(page)).toContainText("Look around");
    await expect(tour(page)).toHaveCount(0);

    // Tab by tab, over a page that loads anew halfway.
    await cards(page).getByRole("button", { name: "Show me" }).click();
    for (const [words, name] of [["Tap for workouts", "Body"], ["Tap for reading", "Mind"]]) {
      await says(page, words);
      await tab(page, name).click();
    }
    await says(page, "Tap for money");
    await page.reload();
    await says(page, "Tap for money");
    for (const [words, name] of [["Tap for money", "Money"], ["Tap for questions", "Ask"], ["Tap for you", "Home"]]) {
      await says(page, words);
      await tab(page, name).click();
    }
    await says(page, "Done");
    await page.waitForURL(/\/home$/);

    // Straight on to the next, which logs real hours.
    await tour(page).getByRole("button", { name: "Log practice" }).click();
    await says(page, "Tap Check in");
    await page.getByRole("main").getByRole("link", { name: "Check in" }).first().click();
    await says(page, "Tap a skill");
    await page.getByRole("button", { name: /Guitar/ }).click();
    await says(page, "Pick your time");
    await page.getByRole("button", { name: "30m", exact: true }).click();
    await says(page, "Tap Confirm");
    await page.getByRole("button", { name: "Confirm" }).click();
    await says(page, "Watch it grow");
    await tour(page).getByRole("button", { name: "OK" }).click();
    await says(page, "Done");
    await tour(page).getByRole("button", { name: "Close the tour" }).click();
    await expect(tour(page)).toHaveCount(0);

    // Both are ticked, and still are on the next visit.
    await page.reload();
    await openList(page);
    for (const name of ["Look around", "Log practice"]) await expect(card(page, name)).toContainText(", done");
    await expect(card(page, "Find anything")).not.toContainText(", done");

    // Escape ends it and leaves what's open underneath alone; a reload doesn't bring it back.
    await card(page, "Find anything").getByRole("button").click();
    await says(page, "Tap Search");
    await page.getByRole("button", { name: /^Search/ }).filter({ visible: true }).first().click();
    await says(page, "Type a few letters");
    await page.keyboard.press("Escape");
    await expect(tour(page)).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Search and go to" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("textbox", { name: "Search and go to" })).toHaveCount(0);
    await page.reload();
    await expect(cards(page)).toBeVisible();
    await expect(tour(page)).toHaveCount(0);

    // Again from the pictures in the Guide, and from Help. The cross ends it as well.
    await page.goto("/guide");
    await page.getByRole("link", { name: "Show me: Look around" }).click();
    await says(page, "Tap for workouts");
    expect(new URL(page.url()).search).toBe("");
    // Under way, it goes where they go and doesn't take them back.
    await page.goto("/settings?section=help");
    await says(page, "Tap for workouts");
    expect(new URL(page.url()).pathname).toBe("/settings");
    await page.getByRole("main").getByRole("button", { name: "Pick your look" }).click();
    await says(page, "Tap your account");
    await tour(page).getByRole("button", { name: "Skip the tour" }).click();
    await expect(tour(page)).toHaveCount(0);
    await page.context().close();
  });
}
