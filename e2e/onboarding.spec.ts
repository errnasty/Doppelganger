import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// Someone's first minutes, each time with an account that has never been used.
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const errors: string[] = [];

async function arrive(browser: Browser, who: number, options = {}) {
  const context = await browser.newContext({ timezoneId: "UTC", ...options });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  await page.goto("/login");
  await page.getByLabel("Email").fill(NEWCOMERS[who].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/welcome");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A picture of you that grows as you do");
  return page;
}

const guide = (page: Page, name = "Getting started") => page.getByRole("main").getByRole("region", { name: "Getting started" }).filter({ hasText: name });
/** Opens the list of steps, and says whether one is ticked. */
async function openSteps(page: Page) {
  const all = page.getByRole("button", { name: /See all steps/ });
  await all.click();
}
const ticked = (page: Page, title: string) => guide(page, "").getByRole("listitem").filter({ hasText: title }).getByText(", done");
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).filter({ visible: true }).getByRole("link", { name, exact: true });

test.afterAll(() => expect(errors).toEqual([]));

for (const [device, options, who] of [["phone", PHONE, 0], ["computer", {}, 1]] as const) {
  test(`the sample opens in seconds and leaves nothing behind, on a ${device}`, async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await arrive(browser, who, options);
    // All three ways on can be seen without scrolling.
    for (const name of ["Look around with sample data", "Start with my own", "Skip"]) {
      await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
    }
    const began = Date.now();
    await page.getByRole("button", { name: "Look around with sample data" }).click();
    await page.waitForURL(/\/home$/);
    await expect(page.getByRole("heading", { name: "Sam Sample" })).toBeVisible();
    // Under a minute to something worth seeing, with a lot to spare.
    expect(Date.now() - began).toBeLessThan(15_000);
    await expect(guide(page, "Things to try")).toBeVisible();

    // Full, not empty, wherever they look.
    await page.goto("/body/activities");
    await expect(page.getByRole("complementary", { name: "Sample data" })).toBeVisible();
    await page.getByRole("main").locator('a[href^="/body/activities/"]:not([href$="upload"])').first().click();
    await expect(page.getByText("You opened a workout. That’s one step done.")).toBeVisible();
    await page.goto("/money");
    await expect(page.getByText("You’ve seen Money. That’s one step done.")).toBeVisible();
    await page.goto("/directory?scope=all");
    await expect(page.getByRole("complementary", { name: "Tip" })).toBeVisible();

    await page.goto("/home");
    await openSteps(page);
    await expect(ticked(page, "Open a run")).toHaveCount(1);
    await expect(ticked(page, "See where the money goes")).toHaveCount(1);
    await expect(ticked(page, "Review a few flashcards")).toHaveCount(0);

    await page.getByRole("button", { name: "Use my own data" }).first().click();
    await page.waitForURL(/\/welcome\?own=1$/);
    await expect(page.getByRole("heading", { name: "What do you want to get better at?" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Sample data" })).toHaveCount(0);
    await page.getByRole("button", { name: "Go to Home without a skill" }).click();
    await page.waitForURL(/\/home$/);
    await expect(page.getByRole("heading", { name: "Sam Sample" })).toHaveCount(0);
    // Their own account holds none of it.
    await page.goto("/money/transactions");
    await expect(page.getByRole("heading", { name: "Your payments go here" })).toBeVisible();
    await page.context().close();
  });
}

for (const [device, options, who] of [["phone", PHONE, 2], ["computer", {}, 3]] as const) {
  test(`starting with their own, steps tick as they are done and stay ticked, on a ${device}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await arrive(browser, who, options);
    await page.getByRole("button", { name: "Start with my own" }).click();
    await page.getByRole("button", { name: "Guitar" }).click();
    await page.getByLabel("What should we call you?").fill("Robin");
    await page.getByRole("button", { name: "Go to my Home" }).click();
    await page.waitForURL(/\/home$/);
    await expect(page.getByRole("heading", { name: "Robin" })).toBeVisible();

    // The skill they picked is there to see, and no rows of dashes are.
    await expect(page.getByRole("main").getByRole("link", { name: "Guitar" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Today" })).toHaveCount(0);
    await expect(page.getByText("No number yet")).toHaveCount(0);

    // The skill is ticked already, so the next thing is today's hours, and then a note.
    await guide(page).getByRole("link", { name: "Check in" }).click();
    await page.waitForURL("**/home/check-in");
    await page.getByRole("button", { name: /Guitar/ }).click();
    await page.getByRole("button", { name: "30m", exact: true }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("main").getByText("Day confirmed")).toBeVisible();
    await page.goto("/home");
    await expect(guide(page).getByText("Write your first note")).toBeVisible();
    await guide(page).getByRole("button", { name: "Write a note" }).click();
    const capture = page.getByRole("dialog");
    await capture.getByRole("textbox").first().fill("Chords I learned today: G, C and D");
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(capture).toHaveCount(0);
    await page.goto("/home");
    await expect(guide(page).getByText("Bring in a workout")).toBeVisible();

    // Any order will do: they pick one from the list.
    await openSteps(page);
    await expect(ticked(page, "Add a skill you practise")).toHaveCount(1);
    await expect(ticked(page, "Write your first note")).toHaveCount(1);
    await guide(page).getByRole("button", { name: "Find anything" }).click();
    await guide(page).getByRole("button", { name: "Open search" }).click();
    await expect(page.getByText("You found search. That’s one step done.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // A look, picked in Settings, where one tip waits and stays closed.
    await page.goto("/settings?section=appearance");
    const tip = page.getByRole("complementary", { name: "Tip" });
    await expect(tip).toBeVisible();
    await tip.getByRole("button", { name: "Close this tip" }).click();
    await expect(tip).toHaveCount(0);
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/preferences") && r.ok()),
      page.getByRole("button", { name: "Ocean" }).click(),
    ]);
    await page.reload();
    await expect(page.getByRole("button", { name: "Ocean" })).toBeVisible();
    await expect(tip).toHaveCount(0);

    // The site step opens the finder itself.
    await page.goto("/home");
    await openSteps(page);
    await expect(ticked(page, "Find anything")).toHaveCount(1);
    await expect(ticked(page, "Make it look like yours")).toHaveCount(1);
    await guide(page).getByRole("button", { name: "Follow a site you like" }).click();
    await guide(page).getByRole("link", { name: "Find sites" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/feeds$/);

    // Hidden stays hidden, on the next visit too, until they ask for it.
    await page.goto("/home");
    await page.getByRole("button", { name: "Hide the getting-started guide" }).click();
    await expect(guide(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Robin" })).toBeVisible();
    await expect(guide(page)).toHaveCount(0);
    await page.goto("/settings?section=help");
    await page.getByRole("button", { name: "Replay getting started" }).click();
    await page.waitForURL(/\/home$/);
    await expect(guide(page)).toBeVisible();
    await openSteps(page);
    // What their data shows is still done; what was only looked at starts over.
    await expect(ticked(page, "Write your first note")).toHaveCount(1);
    await expect(ticked(page, "Find anything")).toHaveCount(0);
    await page.context().close();
  });
}

test("skipping lands on a Home that says what to do, and the welcome doesn't return", async ({ browser }) => {
  const page = await arrive(browser, 4);
  await page.getByRole("button", { name: "Skip" }).click();
  await page.waitForURL(/\/home$/);
  await expect(guide(page).getByText("Add a skill you practise")).toBeVisible();
  await expect(guide(page).getByRole("link", { name: "Add a skill" })).toBeInViewport();
  await page.goto("/welcome");
  await page.waitForURL(/\/home$/);

  // Every empty screen has one thing to do.
  for (const [path, title, button] of [
    ["/body/gym", "Your gym sessions go here", "Log a workout"],
    ["/body/activities", "Your runs, rides and walks go here", "Upload activities"],
    ["/money/transactions", "Your payments go here", "Add an account"],
    ["/home/check-in", "Your day’s practice goes here", "Add a skill"],
    ["/home/week", "Nothing from this week yet", "Add a skill"],
    ["/study", "Remember what you read", "Choose something to learn"],
    ["/directory", "Your notes go here", "New note"],
  ]) {
    await page.goto(path);
    const main = page.getByRole("main");
    await expect(main.getByText(title), path).toBeVisible();
    await expect(main.getByRole("link", { name: button }).or(main.getByRole("button", { name: button })).last(), path).toBeVisible();
  }
  // Mind has one thing to do until a site is followed, and then the brief itself.
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Your morning brief starts here" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Brief options" })).toHaveCount(0);
  await page.getByRole("button", { name: "Find sites to follow" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add The Verge" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Add The Verge" })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Brief options" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your morning brief starts here" })).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText(/Written \d/, { timeout: 20_000 });

  // Body asks before it shows a sign-in, and there is a way back from that.
  await page.goto("/body");
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await page.getByRole("button", { name: /A Garmin watch/ }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.getByRole("button", { name: "Choose another way" }).click();
  await expect(page.getByRole("heading", { name: "What do you record workouts with?" })).toBeVisible();
  await page.context().close();
});

test("someone whose account was emptied can start again, whichever way they choose", async ({ browser }) => {
  test.setTimeout(90_000);
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1 });
  try {
    const page = await arrive(browser, 6);
    // The server has seen them by now, and the row goes away behind its back.
    for (const way of ["Skip", "Start with my own", "Look around with sample data"]) {
      await sql`delete from app.profiles where id = ${NEWCOMERS[6].id}`;
      await page.goto("/home");
      await page.waitForURL(/\/welcome$/);
      await page.getByRole("button", { name: way }).click();
      if (way === "Start with my own") {
        await page.getByRole("button", { name: "Guitar" }).click();
        await page.getByRole("button", { name: "Go to my Home" }).click();
      }
      await page.waitForURL(/\/home$/);
      await expect(page.getByRole("region", { name: "Getting started" }), way).toBeVisible();
    }
    await page.context().close();
  } finally {
    await sql.end();
  }
});

test("nothing is a trap: the menu, the keyboard and the back button all work", async ({ browser }) => {
  const page = await arrive(browser, 5);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.locator("[inert]:visible").count()).toBe(0);
  // Tab reaches every way on, and past them.
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    seen.add(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""));
  }
  for (const name of ["Look around with sample data", "Start with my own", "Skip"]) expect([...seen]).toContain(name);

  // They can walk off to any tab, and Home brings them back to the welcome.
  await tab(page, "Money").click();
  await page.waitForURL(/\/money$/);
  await expect(page.getByRole("heading", { name: "Set up Money" })).toBeVisible();
  await tab(page, "Home").click();
  await page.waitForURL("**/welcome");

  // In the sample, what would reach the outside says so instead.
  await page.getByRole("button", { name: "Look around with sample data" }).click();
  await page.waitForURL(/\/home$/);
  const refusal = page.getByText("This needs your own data. Choose “Use my own data” at the top first.");
  await page.goto("/money/alerts");
  await page.getByRole("button", { name: "Get my forwarding address" }).click();
  await expect(refusal).toBeVisible();
  await page.goto("/body/activities/upload");
  const gpx = '<gpx><trkpt lat="1.3" lon="103.8"><time>2026-11-02T22:00:00Z</time></trkpt></gpx>';
  const add = page.getByRole("button", { name: "Add 1 activity" });
  // A file chosen before the page is ready goes nowhere, so choose it until it shows.
  await expect(async () => {
    await page.locator('input[type="file"]').setInputFiles({ name: "run.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(gpx) });
    await expect(add).toBeVisible({ timeout: 1000 });
  }).toPass();
  await add.click();
  await expect(refusal).toBeVisible();
  // A copy of the sample says that's what it is.
  const copy = await (await page.request.get("/api/export/data")).json();
  expect(copy.about.sample).toBe(true);
  await page.goto("/settings?section=help");
  await expect(page.getByRole("button", { name: "Replay getting started" })).toBeVisible();
  await page.context().close();
});
