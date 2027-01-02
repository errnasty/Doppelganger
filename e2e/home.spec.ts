import { expect, test, type Locator, type Page } from "@playwright/test";
import { PASSWORD, TAG, USER } from "./fixtures.mjs";

// From the first run to a level-up, in order: each step needs the last.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");
test.use({ timezoneId: "UTC" });

let page: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ timezoneId: "UTC" });
  // Kept in the log: after a crash the page only says that there was one.
  page.on("pageerror", (err) => console.log(`page error at ${page.url()}: ${err.stack}`));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/login");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
});
test.afterAll(() => page.close());

const row = (name: string) => page.getByRole("main").getByRole("button", { name: new RegExp(`^${name}`) });

test("the first run creates a double with three skills", async () => {
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "Start with my own" }).click();
  const heading = page.getByRole("heading", { name: "What do you want to get better at?" });
  await expect(heading).toBeVisible();
  // Tailwind's reset must rank below Astryx's styles, whichever file loads first.
  await expect(heading).not.toHaveCSS("font-size", "16px");
  const go = page.getByRole("button", { name: /^Go to/ });
  await expect(go).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByRole("button", { name: "Running" }).click();
  await page.getByRole("button", { name: "Guitar" }).click();
  await page.getByLabel("Something else").fill(TAG.name);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("What should we call you?").fill("Ada II");
  await go.click();
  await page.waitForURL(/\/home$/);
  await expect(page.getByRole("heading", { name: "Ada II" })).toBeVisible();
});

test("Home shows the stats and the skills, and the guide can be put away", async () => {
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: "Getting started" })).toBeVisible();
  await main.getByRole("button", { name: "Hide the getting-started guide" }).click();
  await expect(main.getByRole("region", { name: "Getting started" })).toHaveCount(0);
  // The chart says its numbers, and leaves out what isn't known yet.
  await expect(main.getByRole("img", { name: /^Your double.* Now: Stamina 60, Knowledge 37\. On .*: Stamina 62\.$/ })).toBeVisible();
  await expect(main.getByText("−2 in 90 days")).toBeVisible();
  await expect(main.getByText("Needs weight")).toBeVisible();
  await expect(main.getByText("Good to train")).toBeVisible();
  // One day with hours in it is no pace yet.
  await expect(main.getByText("15m to level 1", { exact: true })).toBeVisible();
});

test("the double takes the top half of a phone, and has its numbers under it on a computer", async ({ browser }) => {
  // Touch screens get larger text, so a narrow window alone isn't a phone.
  const phone = await browser.newPage({
    storageState: await page.context().storageState(),
    viewport: { width: 384, height: 783 },
    hasTouch: true,
    isMobile: true,
    timezoneId: "UTC",
  });
  const place = async (of: Locator) => (await of.boundingBox())!;
  const chartOn = (p: Page) => p.getByRole("main").getByRole("img", { name: /^Your double/ });
  const statOn = (p: Page, name: string) =>
    p.getByRole("main").getByRole("listitem").filter({ has: p.getByRole("link", { name, exact: true }) });
  /** The smallest words in the chart, in pixels on screen. */
  const smallest = () =>
    chartOn(phone).evaluate((el) =>
      Math.min(
        ...[...el.querySelectorAll("text")]
          .filter((t) => getComputedStyle(t).display !== "none")
          .map((t) => parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM()!.a),
      ),
    );
  await phone.goto("/home");
  await expect(chartOn(phone)).toBeVisible();
  for (const [width, height] of [[412, 838], [390, 844], [384, 783], [360, 740], [320, 780]]) {
    await phone.setViewportSize({ width, height });
    const [c, first, last] = [await place(chartOn(phone)), await place(statOn(phone, "Strength")), await place(statOn(phone, "Knowledge"))];
    expect(first.x).toBeGreaterThanOrEqual(c.x + c.width);
    // The world rank above it takes a little more than that on the smallest phones.
    expect(Math.max(c.y + c.height, last.y + last.height)).toBeLessThanOrEqual(height / 2 + (width < 384 ? 20 : 0));
    // About as tall as the chart, give or take a note on two lines, so that Today isn't pushed under the tab bar.
    if (width >= 384) expect(last.y + last.height - first.y).toBeLessThanOrEqual(c.height + 40);
    expect(await smallest()).toBeGreaterThanOrEqual(11);
  }
  await phone.close();

  const before = page.viewportSize()!;
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    const [c, first, last] = [await place(chartOn(page)), await place(statOn(page, "Strength")), await place(statOn(page, "Knowledge"))];
    expect(c.width).toBeGreaterThan(350);
    expect(first.y).toBeGreaterThanOrEqual(c.y + c.height);
    expect(last.y).toBe(first.y);
  } finally {
    await page.setViewportSize(before);
  }
});

test("one suggestion at a time, from any tab", async () => {
  const suggestion = page.getByRole("region", { name: "Suggestion" });
  await expect(suggestion.getByRole("heading", { name: "You’re ready to train, and it’s been 3 days since the gym." })).toBeVisible();
  await suggestion.getByRole("button", { name: "Something else" }).click();
  await expect(suggestion.getByRole("heading", { name: /cards? (is|are) due/ })).toBeVisible();
  await suggestion.getByRole("link", { name: /^Review/ }).click();
  await page.waitForURL(/\/study\?tab=review$/);
  await page.goBack();
  await page.waitForURL(/\/home$/);
});

test("the opening plays when the app starts, not on every visit", async () => {
  const playing = page.locator("[data-opening]");
  await page.goto("/home");
  await expect(playing).toHaveCount(1);
  await page.getByRole("link", { name: "Body", exact: true }).first().click();
  await page.waitForURL(/\/body$/);
  await page.getByRole("link", { name: "Home", exact: true }).first().click();
  await page.waitForURL(/\/home$/);
  await expect(page.getByRole("heading", { name: "Ada II" })).toBeVisible();
  await expect(playing).toHaveCount(0);
});

test("the check-in is filled in, and a confirmed hour levels up", async () => {
  await page.goto("/home/check-in");
  await expect(row("Running")).toContainText("45m");
  await expect(row(TAG.name)).toContainText("25m");
  await expect(row("Guitar")).toContainText("Add time");
  await row("Guitar").click();
  await page.getByRole("button", { name: "1h", exact: true }).click();
  await row("Running").click();
  await page.getByLabel("Or exact minutes for Running").fill("50");
  await page.getByRole("button", { name: "Confirm" }).click();

  const moment = page.getByRole("dialog");
  await expect(moment.getByText("Guitar")).toBeVisible();
  await expect(moment.getByText("1 hour of practice behind you.")).toBeVisible();
  await moment.getByRole("button", { name: "Continue" }).click();
  await expect(moment).toHaveCount(0);
  await expect(page.getByRole("main").getByText("Day confirmed")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("main").getByText("Level 1, Novice")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // The correction holds although the watch still says 45.
  await page.goto("/home/check-in");
  await expect(row("Running")).toContainText("50m");
  await expect(row("Running")).toContainText("Counted 45m");
  // The day's hours run into the chart on Home, which can be used meanwhile.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const streams = page.locator("canvas[data-symbols=pour]");
  await expect(streams).toBeVisible();
  await expect(streams).toHaveCount(0);
  await page.goto("/home");
  await expect(page.getByRole("img", { name: /^Your double/ })).toBeVisible();
  await expect(streams).toHaveCount(0);
});

test("another skill can be added", async () => {
  await page.goto("/home/skills/new");
  await page.getByLabel("Skill", { exact: true }).fill("Chess");
  await page.getByRole("button", { name: "Add skill" }).click();
  await expect(page.getByRole("heading", { name: "Chess" })).toBeVisible();
  await expect(page.getByText("Nothing yet. The first hour is level 1.")).toBeVisible();
});

test("a skill has its own page and can be stopped", async () => {
  await page.goto("/home");
  await page.getByRole("main").getByRole("link", { name: "Guitar", exact: true }).click();
  await expect(page.getByText("3h to level 2")).toBeVisible();
  await expect(page.getByText("You log them in the check-in.")).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Stop tracking" }).click();
  await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Stop tracking" }).click();
  await page.waitForURL(/\/home$/);
  await expect(page.getByRole("link", { name: /Running/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Guitar/ })).toHaveCount(0);

  // It can be found again, with its hours.
  await page.goto("/home/skills/new");
  await page.getByRole("button", { name: "Resume Guitar" }).click();
  await page.waitForURL(/\/home\/skills\/[0-9a-f-]+$/);
  await expect(page.getByText("3h to level 2")).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Stop tracking" }).click();
  await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Stop tracking" }).click();
  await page.waitForURL(/\/home$/);
});

test("Back and bad links always lead somewhere", async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/home/skills/new");
  await page.getByRole("link", { name: "Back to Home" }).click();
  await page.waitForURL(/\/home$/);
  await page.goto("/money/accounts/bogus");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Go to Home" }).click();
  await page.waitForURL(/\/home$/);
});

test("Connections shows what each source is doing, and leads to it", async () => {
  await page.goto("/settings?section=help");
  await page.getByRole("link", { name: "See connections" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeVisible();
  for (const part of ["Body", "Money", "Mind", "Home"]) await expect(page.getByRole("heading", { level: 2, name: part })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Interactive Brokers/ })).toContainText("Not set up");
  await expect(page.getByRole("link", { name: /^Weekly backup/ })).toBeVisible();
  await page.getByRole("link", { name: /^Bank files/ }).click();
  await page.waitForURL("**/money/transactions/import");
});

test("the scheduled jobs want the secret", async () => {
  for (const job of ["checkin", "snapshot"]) {
    expect((await page.request.get(`/api/cron/${job}`)).status(), job).toBe(401);
    const ok = await page.request.get(`/api/cron/${job}`, { headers: { Authorization: "Bearer e2e" } });
    expect(ok.status(), job).toBe(200);
    // Logs keep what a job says, so it names nobody.
    expect(await ok.text()).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  }
  expect(errors).toEqual([]);
});
