import { expect, test, type Page } from "@playwright/test";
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
  await page.waitForURL("**/home/setup");
  const heading = page.getByRole("heading", { name: "Create your double" });
  await expect(heading).toBeVisible();
  // Tailwind's reset must rank below Astryx's styles, whichever file loads first.
  await expect(heading).not.toHaveCSS("font-size", "16px");
  await expect(page.getByRole("button", { name: "Next" })).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByLabel("Name").fill("Ada II");
  await page.getByRole("button", { name: "Next" }).click();

  await page.getByRole("button", { name: "Running" }).click();
  await page.getByRole("button", { name: "Guitar" }).click();
  await page.getByLabel("Something else").fill(TAG.name);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Next with 3 skills" }).click();

  // Running and the skill named like a tag are linked already.
  await expect(page.getByText("Counted for you.")).toBeVisible();
  await expect(page.getByText("Counts reading, flashcards and quizzes")).toBeVisible();
  await expect(page.getByText("You'll log it in the check-in.")).toBeVisible();
  await page.getByRole("button", { name: "Meet your double" }).click();
  await page.waitForURL(/\/home$/);
  await expect(page.getByRole("heading", { name: "Ada II" })).toBeVisible();
});

test("Home shows the stats, the skills and what's left to set up", async () => {
  const main = page.getByRole("main");
  // The chart says its numbers, and leaves out what isn't known yet.
  await expect(main.getByRole("img", { name: /^Your double.* Now: Stamina 61\. On .*: Strength 47, Stamina 66\.$/ })).toBeVisible();
  await expect(main.getByText("−5 in 90 days")).toBeVisible();
  await expect(main.getByText("0 of 10 cards reviewed")).toBeVisible();
  await expect(main.getByText("Good to train")).toBeVisible();
  await expect(main.getByText("15m to level 1, about 3 days at this pace")).toBeVisible();
  await expect(main.getByRole("link", { name: "Set a race goal" })).toBeVisible();
  await main.getByRole("button", { name: "Hide" }).click();
  await expect(main.getByText("Still to set up")).toHaveCount(0);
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

test("the scheduled jobs want the secret", async () => {
  for (const job of ["checkin", "snapshot"]) {
    expect((await page.request.get(`/api/cron/${job}`)).status(), job).toBe(401);
    const ok = await page.request.get(`/api/cron/${job}`, { headers: { Authorization: "Bearer e2e" } });
    expect(ok.status(), job).toBe(200);
  }
  expect(errors).toEqual([]);
});
