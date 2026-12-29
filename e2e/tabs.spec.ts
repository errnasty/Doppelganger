import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { MOCK_PORT, PASSWORD, TABS_USER } from "./fixtures.mjs";

// Someone on a phone going back and forth between the tabs.
const DB = process.env.E2E_DATABASE_URL;
test.describe.configure({ mode: "serial" });
test.skip(!DB, "needs E2E_DATABASE_URL");
const sql = DB ? postgres(DB, { max: 1, idle_timeout: 5, connection: { search_path: "app,public" } }) : null!;

let page: Page;
const errors: string[] = [];
const main = () => page.getByRole("main");
const tab = (name: string) => page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name, exact: true }).tap();
const sleep = (ms: number) => fetch(`http://localhost:${MOCK_PORT}/sleep`, { method: "POST", body: JSON.stringify({ id: TABS_USER.id, ms }) });

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 384, height: 600 }, hasTouch: true, isMobile: true, timezoneId: "UTC" });
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  await sleep(6_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(TABS_USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).tap();
  await page.waitForURL(/\/home/);
});
test.afterAll(() => page?.close());

test("Home opens while Body's server sleeps, and so does Body; both fill in by themselves", async () => {
  await expect(main().getByText("Waking up").first()).toBeVisible({ timeout: 4_000 });
  await tab("Body");
  await expect(main().getByText(/Waking up its server/)).toBeVisible();
  await expect(main().getByText("Readiness").first()).toBeVisible({ timeout: 12_000 });
  await tab("Home");
  await page.waitForURL(/\/home$/);
  await expect(main().getByText("Waking up")).toHaveCount(0);
  await expect(main().getByText("Can’t be reached right now")).toHaveCount(0);
});

test("a tab opens where it was left, and the open tab's button goes to its top", async () => {
  const down = () => page.locator(".page-frame:not([data-leaving]) [data-scroller]").last().evaluate((el) => el.scrollTop);
  await page.goto("/body");
  await expect(main().getByText("Readiness").first()).toBeVisible();
  await page.locator("[data-scroller]").evaluate((el) => el.scrollTo(0, 250));
  await tab("Money");
  await page.waitForURL(/\/money$/);
  expect(await down()).toBe(0);
  await tab("Body");
  await page.waitForURL(/\/body$/);
  await expect.poll(down).toBe(250);
  await tab("Body");
  await expect.poll(down).toBe(0);
});

test("the selector glides to the tab that's tapped, in that tab's colour", async () => {
  const selector = page.locator("[data-selector]");
  const middle = (el: Element) => { const box = el.getBoundingClientRect(); return Math.round(box.left + box.width / 2); };
  const link = (name: string) => page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name, exact: true });
  const colour = () => selector.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.goto("/body");
  const from = await link("Body").evaluate(middle);
  await expect.poll(() => selector.evaluate(middle)).toBe(from);
  const orange = await colour();
  // Notes every place it's seen in on the way.
  await selector.evaluate((el) => {
    const seen: number[] = ((window as unknown as { seen: number[] }).seen = []);
    const look = () => { seen.push(el.getBoundingClientRect().left + el.clientWidth / 2); requestAnimationFrame(look); };
    look();
  });
  await tab("Money");
  await page.waitForURL(/\/money$/);
  const to = await link("Money").evaluate(middle);
  await expect.poll(() => selector.evaluate(middle)).toBe(to);
  expect((await page.evaluate(() => (window as unknown as { seen: number[] }).seen)).some((x) => x > from + 5 && x < to - 5)).toBe(true);
  // The name under it fades to the same colour, in its own time.
  await expect(async () => expect(await colour()).toBe(await link("Money").evaluate((el) => getComputedStyle(el).color))).toPass({ timeout: 5_000 });
  expect(await colour()).not.toBe(orange);
  // Settings belongs to no tab.
  await page.goto("/settings");
  await expect(link("Home")).toBeVisible();
  await expect(selector).toHaveCount(0);
});

test("someone who scrolls while the app is still starting stays where they are", async ({ browser }) => {
  const early = await browser.newContext({ storageState: await page.context().storageState(), viewport: { width: 384, height: 600 } });
  const opened = await early.newPage();
  // The page is there, and its code is still on the way.
  let start = () => {};
  const held = new Promise<void>((go) => (start = go));
  await opened.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await opened.goto("/body", { waitUntil: "commit" });
  const place = opened.locator("[data-scroller]:not([data-skeleton])").last();
  const down = () => place.evaluate((el) => el.scrollTop);
  await expect(opened.getByText("Readiness").first()).toBeVisible();
  await place.evaluate((el) => el.scrollTo(0, 150));
  start();
  await expect.poll(() => place.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
  await opened.waitForTimeout(500);
  expect(await down()).toBe(150);
  await early.close();
});

test("a conversation in Ask is still there after a visit to another tab", async () => {
  await tab("Ask");
  await page.waitForURL(/\/ask/);
  const box = page.getByRole("textbox", { name: "Your question" });
  await box.fill("What do spring tides need?");
  await box.press("Enter");
  // Off to another tab while the answer is still being written.
  await expect(page).toHaveURL(/thread=/);
  const asked = page.url();
  await tab("Money");
  await page.waitForURL(/\/money$/);
  await page.waitForTimeout(800);
  await tab("Ask");
  await expect(main().getByText("What do spring tides need?").filter({ visible: true }).first()).toBeVisible();
  await expect(main().getByText(/line up/).filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL(asked);
});

test("a tab opened from an older copy is brought up to date by itself", async () => {
  await page.clock.install();
  await page.goto("/home");
  await page.waitForTimeout(1_500);
  await tab("Money");
  await page.waitForURL(/\/money$/);
  await sql`update profiles set display_name = 'Eve' where id = ${TABS_USER.id}`;
  await page.clock.fastForward("02:00");
  await tab("Home");
  await page.waitForURL(/\/home$/);
  await expect(main().getByRole("heading", { level: 1, name: "Eve" })).toBeVisible();
});

test("leaving Mind while it is still loading doesn't make the other tabs load again", async () => {
  await page.goto("/home");
  await expect(main().getByRole("heading", { level: 1 })).toBeVisible();
  await tab("Money");
  await page.waitForURL(/\/money$/);
  await page.waitForTimeout(1500);
  const again: string[] = [];
  page.on("request", (r) => {
    if (/_rsc=/.test(r.url()) || r.method() === "POST") again.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  // What Mind reads by itself is still on its way when the next tab is opened.
  await page.route("**/api/study/**", async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue().catch(() => {});
  });
  await tab("Mind");
  await page.waitForURL(/\/today$/);
  await tab("Money");
  await page.waitForURL(/\/money$/);
  await page.waitForTimeout(1500);
  await page.unroute("**/api/study/**");
  expect(again.filter((r) => /^POST|\/(home|body|money|ask)$/.test(r))).toEqual([]);
});

test("without a connection, open tabs still open and a new screen says what's wrong", async () => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.goto("/home");
  await page.waitForTimeout(2_000);
  await page.context().setOffline(true);
  await tab("Money");
  await page.waitForURL(/\/money$/);
  await expect(main().getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/money/insights");
  await expect(page.getByRole("heading", { level: 1, name: "You're offline" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(page.locator("#art")).toBeVisible();
  await page.context().setOffline(false);
  // By itself, now that there is one.
  await expect(page.getByRole("heading", { name: "You're offline" })).toHaveCount(0, { timeout: 10_000 });
  await page.waitForURL(/insights$/);

  // Nor does it depend on hearing about it: that comes once, and can come too soon.
  await page.addInitScript(() => addEventListener("online", (e) => e.stopImmediatePropagation(), true));
  await page.context().setOffline(true);
  await page.goto("/money/budgets");
  await expect(page.getByRole("heading", { level: 1, name: "You're offline" })).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByRole("heading", { name: "You're offline" })).toHaveCount(0, { timeout: 15_000 });
});

test("nothing broke on the way", () => {
  expect(errors).toEqual([]);
});
