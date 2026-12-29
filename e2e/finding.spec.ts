import { expect, test, type Page } from "@playwright/test";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// Finding things again on a phone: search over every tab, a payment by its amount, and one whole day.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "UTC" };
let page: Page;
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage(PHONE);
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  await page.goto("/login");
  await page.getByLabel("Email").fill(NEWCOMERS[10].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "Look around with sample data" }).click();
  await page.waitForURL(/\/home$/);
});
test.afterAll(() => page?.close());

const payments = () => page.locator("[data-beside] li a");

test("payments narrow as they are typed, by place and by amount", async () => {
  await page.goto("/money/transactions");
  await expect(payments().first()).toBeVisible();
  const row = payments().filter({ hasText: /\d+\.[1-9]\d/ }).first();
  const amount = (await row.innerText()).match(/\d+\.\d\d/)![0];
  const search = page.getByRole("searchbox").or(page.getByPlaceholder(/Search/)).first();
  await search.fill(amount);
  await page.waitForURL(/q=/);
  await expect(payments().first()).toContainText(amount);
  for (const text of await payments().allInnerTexts()) expect(text).toContain(amount);
  await search.fill("zzzz");
  await expect(page.getByText("Nothing matches.")).toBeVisible();
});

test("search finds a skill, a payment and a screen by what people call it", async () => {
  await page.goto("/home");
  const skill = "Spanish";
  await page.getByRole("button", { name: /Search|Find/ }).first().click();
  const box = page.getByRole("dialog").getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first();
  await box.fill(skill.toLowerCase());
  const found = (name: string | RegExp) => page.getByRole("dialog").getByRole("button", { name });
  await expect(page.getByRole("dialog").getByText("Yours", { exact: true })).toBeVisible();
  await expect(found(/^Spanish Level \d+$/)).toBeVisible();
  await box.fill("noodle");
  await expect(found(/^Noodle Corner/).first()).toBeVisible();
  await box.fill("your day");
  await found(/^Your day/).first().click();
  await page.waitForURL("**/home/day");
});

test("a day has every tab on one page, with money that can be hidden", async () => {
  await expect(page.getByRole("heading", { level: 1, name: "Your day" })).toBeVisible();
  await expect(page.getByText("Today so far")).toBeVisible();
  await expect(page.getByRole("button", { name: "Day after" })).toBeDisabled();
  await page.getByRole("button", { name: "Day before" }).click();
  await page.waitForURL(/day=/);
  await expect(page.getByText("Yesterday")).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByText("Sleep, the night before")).toBeVisible();
  // A day with something spent, whichever it is.
  const spent = main.locator("section").filter({ has: page.getByRole("heading", { name: "Money" }) });
  for (let back = 0; back < 10 && !(await spent.count()); back++) {
    const was = page.url();
    await page.getByRole("button", { name: "Day before" }).click();
    await page.waitForURL((url) => url.href !== was);
  }
  // The sample shows its amounts, and one button hides them all.
  await expect(spent.getByText(/\$\d/).first()).toBeVisible();
  await spent.getByRole("button", { name: "Hide amounts" }).click();
  await expect(spent.getByText(/\$\d/)).toHaveCount(0);
  await spent.getByRole("button", { name: "Show amounts" }).click();
  await expect(spent.getByText(/\$\d/).first()).toBeVisible();
  // A day still to come is today.
  await page.goto("/home/day?day=2999-01-01");
  await expect(page.getByText("Today so far")).toBeVisible();
});

test("Feeds and Directory open on their lists, and picking several starts from a row's menu", async () => {
  await page.goto("/directory");
  const actions = page.getByRole("button", { name: "Item actions" }).first();
  await expect(actions).toBeVisible();
  await expect(actions).toHaveCSS("opacity", "1");
  await actions.click();
  await page.getByRole("menuitem", { name: "Select" }).click();
  await expect(page.getByText("1 selected")).toBeVisible();
  // Picking from the folders leads back to the list.
  await page.goto("/directory");
  await page.getByRole("button", { name: "Folders" }).click();
  await page.waitForURL(/folders=1/);
  await page.getByRole("button", { name: /Spanish/ }).first().click();
  await page.waitForURL((url) => !url.searchParams.has("folders") && url.search !== "");
  await expect(actions).toBeVisible();
  await page.goto("/feeds");
  await expect(page.getByRole("button", { name: "Article actions" }).first()).toHaveCSS("opacity", "1");
  expect(errors).toEqual([]);
});

test("someone with one skill and nothing else sees the skill, and no dashes", async ({ browser }) => {
  const own = await browser.newPage(PHONE);
  await own.goto("/login");
  await own.getByLabel("Email").fill(NEWCOMERS[11].email);
  await own.getByLabel("Password").fill(PASSWORD);
  await own.getByRole("button", { name: "Sign in" }).click();
  await own.waitForURL("**/welcome");
  await own.getByRole("button", { name: "Start with my own" }).click();
  await own.getByRole("button", { name: "Guitar" }).click();
  await own.getByRole("button", { name: "Go to my Home" }).click();
  await own.waitForURL(/\/home$/);
  const main = own.getByRole("main");
  await expect(main.getByRole("link", { name: "Guitar" })).toBeVisible();
  await expect(main.getByText("–", { exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Your week" })).toHaveCount(0);
  await own.close();
});
