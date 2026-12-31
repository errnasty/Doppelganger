import { expect, test, type Page } from "@playwright/test";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// Someone on a phone making Home their own, with the sample data so that every card has something in it.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

let page: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "UTC" });
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  await page.goto("/login");
  await page.getByLabel("Email").fill(NEWCOMERS[7].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "Look around with sample data" }).click();
  await page.waitForURL(/\/home$/);
  await page.getByRole("button", { name: "Hide the getting-started guide" }).click();
});
test.afterAll(() => page?.close());

const main = () => page.getByRole("main");
const part = (name: string) => main().getByRole("heading", { level: 2, name, exact: true });
const card = (name: string) => page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) }).last();
const back = async () => {
  await page.getByRole("link", { name: "Home", exact: true }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/home$/);
};

const CARDS = ["Daily Brief", "Investment return", "Investment movers", "Investment allocation", "Budgets", "Pick up reading", "Tasks", "Latest activities"];

test("cards are added from Home, and are there on the way back", async () => {
  await expect(part("Daily Brief")).toHaveCount(0);
  await main().getByRole("link", { name: "Edit Home" }).click();
  await page.waitForURL(/\/settings\?section=home$/);
  for (const name of CARDS) {
    const one = page.getByRole("switch", { name: `Show ${name}`, exact: true });
    await expect(one).not.toBeChecked();
    await one.click();
    await expect(one).toBeChecked();
  }
  // Straight back, without a reload: what they hold is fetched by itself.
  await back();
  for (const name of CARDS) await expect(part(name)).toBeVisible();
  // Its usual place is behind Today, not at the end.
  const order = await main().getByRole("heading", { level: 2 }).allInnerTexts();
  expect(order.indexOf("Daily Brief")).toBe(order.indexOf("Today") + 1);
});

test("the small Daily Brief gives the top story and opens the whole of it", async () => {
  const brief = card("Daily Brief");
  await expect(brief.getByText("Testing yourself beats reading again")).toBeVisible();
  await expect(brief.getByText("Most of your running should be easy")).toBeVisible();
  await expect(brief.getByText(/^Today, \d\d:\d\d$/)).toBeVisible();
  // References and markdown belong to the full one.
  expect(await brief.innerText()).not.toMatch(/\[\d|\*\*/);
  await brief.getByRole("link").click();
  await page.waitForURL(/\/today$/);
  await back();
});

test("amounts in a card stay hidden like the others, and a task can be ticked and unticked", async () => {
  await expect(card("Budgets").getByText(/% used/).first()).toBeVisible();
  await expect(card("Budgets").getByText(/^\$\d.* left this month$/).first()).toBeVisible();
  await main().getByRole("button", { name: "Hide amounts" }).click();
  for (const name of ["Budgets", "Investment return", "Investment movers", "Investment allocation"]) {
    expect(await card(name).innerText(), name).not.toMatch(/\$\s?\d/);
  }
  // Percentages say nothing about how much there is.
  await expect(card("Investment allocation")).toContainText(/Shares \d+%/);
  await expect(card("Investment return")).toContainText(/[+−]\d+\.\d+%/);
  const task = card("Tasks").getByRole("checkbox").first();
  const saved = () => page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  for (const on of [true, false, true, false]) {
    const answer = saved();
    await task.click();
    await answer;
    // A save that is refused puts the tick back a moment after its answer.
    await page.waitForTimeout(500);
    await expect(task).toBeChecked({ checked: on });
  }
  await expect(card("Tasks").getByRole("alert")).toHaveCount(0);
  // Left ticked, its words come apart and it folds away.
  const row = card("Tasks").locator("[data-task]").first();
  await task.click();
  await expect(row.locator(".loose-letter").first()).toBeAttached({ timeout: 8000 });
  await expect(row.locator(".collapse-rows")).toHaveAttribute("data-open", "false");
  await page.reload();
  await expect(card("Pick up reading").getByRole("link").first()).toBeVisible();
  await expect(card("Latest activities").getByRole("link").nth(1)).toBeVisible();
});

test("choosing a shortcut puts them on Home, and eight is the most", async () => {
  await page.goto("/settings?section=home");
  const option = (name: string) => page.getByRole("checkbox", { name, exact: true });
  for (const name of ["Review cards", "Import payments", "Gym log", "Directory"]) await option(name).click();
  await expect(option("Trends")).toBeDisabled();
  await option("Import payments").click();
  await expect(option("Trends")).toBeEnabled();
  await expect(page.getByRole("switch", { name: "Show Shortcuts", exact: true })).toBeChecked();
  await back();
  const shortcuts = main().getByRole("navigation", { name: "Shortcuts" });
  await expect(shortcuts.getByRole("listitem")).toHaveText(["Log a workout", "New note", "Add a payment", "Ask", "Review cards", "Gym log", "Directory"]);
  // One opens a window on the spot, the others a screen.
  await shortcuts.getByRole("button", { name: "New note" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await shortcuts.getByRole("link", { name: "Gym log" }).click();
  await page.waitForURL(/\/body\/gym$/);
});

test("it all stays after a reload, fits the screen, and comes off again", async () => {
  await page.goto("/home");
  await expect(part("Daily Brief")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await main().getByRole("link", { name: "Edit Home" }).click();
  await page.getByRole("switch", { name: "Show Daily Brief", exact: true }).click();
  await back();
  await expect(part("Today")).toBeVisible();
  await expect(part("Daily Brief")).toHaveCount(0);
  expect(errors).toEqual([]);
});
