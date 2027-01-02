import { expect, test, type Page } from "@playwright/test";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// The small things: a list with what's open beside it, a payment slid aside, a task that folds away.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

let wide: Page;
let phone: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  wide = await browser.newPage({ viewport: { width: 1360, height: 820 }, timezoneId: "UTC" });
  await wide.goto("/login");
  await wide.getByLabel("Email").fill(NEWCOMERS[8].email);
  await wide.getByLabel("Password").fill(PASSWORD);
  await wide.getByRole("button", { name: "Sign in" }).click();
  await wide.waitForURL("**/welcome");
  await wide.getByRole("button", { name: "Look around with sample data" }).click();
  await wide.waitForURL(/\/home$/);
  phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    timezoneId: "UTC",
    storageState: await wide.context().storageState(),
  });
  for (const p of [wide, phone]) p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.stack}`));
});
test.afterAll(async () => {
  await wide?.close();
  await phone?.close();
});

const rows = (p: Page) => p.locator("[data-beside] li a");

test("on a wide screen a payment opens beside the list, and a change shows in both", async () => {
  // The sample's salary comes on the 25th, and has no "Paid to".
  const paid = rows(wide).filter({ hasNotText: "salary" }).nth(1);
  // Inside the page: while it streams in, a hidden copy waits outside.
  const nothingOpen = wide.locator("#content").getByText("Pick a payment to open it here.");
  await wide.goto("/money/transactions");
  await expect(nothingOpen).toBeVisible();
  await paid.click();
  const pane = wide.getByRole("complementary", { name: "Open payment" });
  await expect(pane.getByRole("heading", { level: 2, name: "Payment" })).toBeVisible();
  await expect(wide.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(paid).toHaveAttribute("aria-current", "true");
  await pane.getByLabel("Paid to").fill("Changed here");
  await pane.getByRole("button", { name: "Save" }).click();
  await expect(nothingOpen).toBeVisible();
  await expect(paid).toContainText("Changed here");
});

test("the keyboard goes into what it opened, and back to the row", async () => {
  await rows(wide).nth(2).focus();
  await wide.keyboard.press("Enter");
  const pane = wide.getByRole("complementary", { name: "Open payment" });
  await expect(pane).toBeFocused();
  await wide.keyboard.press("Tab");
  await wide.keyboard.press("Enter");
  await expect(rows(wide).nth(2)).toBeFocused();
});

test("activities and gym sessions open beside their lists too", async () => {
  await wide.goto("/body/activities");
  await rows(wide).first().click();
  await expect(wide.getByRole("complementary", { name: "Open activity" }).getByRole("heading", { level: 2 }).first()).toBeVisible();
  await wide.goto("/body/gym");
  await wide.locator("[data-beside] .astryx-card").filter({ has: wide.locator('a[href^="/body/gym/"]:not([href*="new"])') }).first().click();
  await expect(wide.getByRole("complementary", { name: "Open workout" }).getByRole("heading", { name: "Muscles worked" })).toBeVisible();
});

test("the same address on a phone is the payment's own page", async () => {
  await phone.goto("/money/transactions");
  const href = (await rows(phone).first().getAttribute("href"))!;
  await phone.goto(`/money/transactions?open=${href.split("/").at(-1)}`);
  await phone.waitForURL(`**${href}`);
  await expect(phone.getByRole("heading", { level: 1, name: "Payment" })).toBeVisible();
});

test("a payment slid aside is filed without opening it", async () => {
  await phone.goto("/money/transactions");
  const row = phone.locator(".swipe-row").filter({ hasNotText: "salary" }).first();
  const category = row.getByRole("button", { name: /^Category/ });
  // Out of reach until it's slid open.
  await expect(category).toHaveCount(0);
  await row.evaluate((el) => el.scrollTo({ left: 400 }));
  await category.click();
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await phone.getByRole("menuitem", { name: "Gifts & family" }).click();
  await expect(row).toContainText("Gifts & family");
  await row.evaluate((el) => el.scrollTo({ left: 400 }));
  await row.getByRole("button", { name: /^Split/ }).click();
  // Splitting asks for the person's share, and shows it on the payment.
  const split = phone.getByRole("dialog", { name: "Split with friends" });
  await split.getByRole("radio", { name: "4" }).click();
  await expect(split.getByText(/counts under Split with friends until they pay you back/)).toBeVisible();
  await split.getByRole("button", { name: "Split it" }).click();
  await expect(split).toBeHidden();
  await expect(row).toContainText("Your share");
  await expect(row).toContainText("Gifts & family");
  // From the payment's own page it can be put back.
  await row.locator("a").click();
  await phone.waitForURL(/transactions\/[0-9a-f-]{36}$/);
  await phone.getByRole("button", { name: "Change", exact: true }).click();
  await split.getByRole("button", { name: "Don't split" }).click();
  await expect(split).toBeHidden();
  await expect(phone.getByText("Paid for friends too?")).toBeVisible();
});

test("the action button fades as far as the list is scrolled, and comes back the same way", async () => {
  await phone.goto("/money/transactions");
  const add = phone.getByRole("button", { name: "Add a payment" }).locator("..");
  const list = phone.locator("[data-scroller]").first();
  // In steps, as under a finger.
  const shownAt = async (top: number) => {
    await list.evaluate((el, top) => el.scrollTo({ top }), top);
    await phone.waitForTimeout(80);
    return Number(await add.evaluate((el) => getComputedStyle(el).opacity));
  };
  await expect(add).toHaveCSS("opacity", "1");
  // Nothing listens to the scrolling until the app has started.
  await expect(async () => {
    await shownAt(0);
    await shownAt(1);
    expect(await shownAt(41)).toBeCloseTo(0.75, 1);
  }).toPass({ timeout: 10_000 });
  // It stays there while the finger does.
  await phone.waitForTimeout(400);
  await expect(add).toHaveCSS("opacity", /^0\.7/);
  expect(await shownAt(81)).toBeCloseTo(0.5, 1);
  expect(await shownAt(400)).toBe(0);
  await expect(add).toHaveCSS("pointer-events", "none");
  expect(await shownAt(320)).toBeCloseTo(0.5, 1);
  expect(await shownAt(0)).toBe(1);
});

test("a row grows into its page and the page shrinks back, unless things should stay still", async () => {
  // Counts the cards that move between the two.
  await phone.evaluate(() => {
    const seen = window as unknown as { moved: number };
    seen.moved = 0;
    new MutationObserver((all) => {
      for (const m of all) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.matches(".fixed.bg-card.pointer-events-none")) seen.moved++;
    }).observe(document.body, { childList: true });
  });
  const moved = () => phone.evaluate(() => (window as unknown as { moved: number }).moved);
  const thereAndBack = async () => {
    await rows(phone).nth(3).click();
    await phone.waitForURL(/transactions\/[0-9a-f-]{36}$/);
    await expect(phone.getByRole("heading", { level: 1, name: "Payment" })).toBeVisible();
    await phone.goBack();
    await expect(phone.getByRole("heading", { level: 1, name: "Payments" })).toBeVisible();
  };
  await thereAndBack();
  await expect.poll(moved).toBe(2);
  await expect(phone.locator(".fixed.bg-card.pointer-events-none")).toHaveCount(0);
  await phone.emulateMedia({ reducedMotion: "reduce" });
  await thereAndBack();
  expect(await moved()).toBe(2);
  await phone.emulateMedia({ reducedMotion: null });
});

test("changing tabs slides the old page out beside the new one, unless things should stay still", async () => {
  await phone.goto("/home");
  await phone.waitForLoadState("networkidle");
  const main = phone.locator("#content");
  await phone.evaluate(() => {
    const seen = window as unknown as { slid: string[] };
    seen.slid = [];
    new MutationObserver((all) => {
      for (const m of all)
        for (const n of m.addedNodes)
          if (n instanceof HTMLElement && n.matches("[data-leaving]")) seen.slid.push(`${n.dataset.tab} ${n.inert} ${n.getAnimations().length}`);
    }).observe(document.querySelector("#content")!, { childList: true });
  });
  const slid = () => phone.evaluate(() => (window as unknown as { slid: string[] }).slid);
  const tab = (name: string) => phone.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name }).click();
  await tab("Money");
  await phone.waitForURL(/\/money$/);
  await expect.poll(slid).toEqual(["home true 1"]);
  // One page is left, and the colour is the new tab's.
  await expect(main.locator(".page-frame")).toHaveCount(1);
  await expect(phone.locator("html")).toHaveAttribute("data-tab", "money");
  await phone.emulateMedia({ reducedMotion: "reduce" });
  await tab("Home");
  await phone.waitForURL(/\/home$/);
  await expect(main.locator(".page-frame")).toHaveCount(1);
  expect(await slid()).toHaveLength(1);
  await phone.emulateMedia({ reducedMotion: null });
});

test("the account menu fills the phone's screen, and hands over to what was picked", async () => {
  const button = phone.getByRole("button", { name: "Account" });
  const menu = phone.getByRole("dialog", { name: "Account" });
  await button.click();
  await expect(menu.getByRole("listitem")).toHaveText(["New note", "Dark mode", "What's new", "Send feedback", "Guide", "Front page", "Settings", "Sign out"]);
  expect(await menu.evaluate((el) => el.getBoundingClientRect().width)).toBe(390);
  await phone.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.click();
  await menu.getByRole("button", { name: "New note" }).click();
  await expect(menu).toHaveCount(0);
  await expect(phone.getByRole("dialog").getByRole("textbox").first()).toBeFocused();
  await phone.keyboard.press("Escape");
  await expect(phone.getByRole("dialog")).toHaveCount(0);
  await button.click();
  await menu.getByRole("link", { name: "Settings" }).click();
  await phone.waitForURL("**/settings");
  await expect(menu).toHaveCount(0);
});

test("the front page opens without signing out, and leads back into the app", async () => {
  await phone.goto("/money");
  await phone.getByRole("button", { name: "Account" }).click();
  await phone.getByRole("dialog", { name: "Account" }).getByRole("link", { name: "Front page" }).click();
  await expect(phone.getByRole("heading", { level: 1, name: /Your real life/ })).toBeVisible();
  await expect(phone.getByRole("link", { name: /Sign in|Create/ })).toHaveCount(0);
  await phone.reload();
  await expect(phone.getByRole("heading", { level: 1, name: /Your real life/ })).toBeVisible();
  await phone.getByRole("link", { name: "Open the app" }).first().click();
  await phone.waitForURL("**/home");
  // On its own, the address still opens the app.
  await phone.goto("/");
  await phone.waitForURL("**/home");
});

test("Feeds and the Directory are apart, each with its screens behind its name", async () => {
  await phone.goto("/feeds");
  await phone.getByRole("radio", { name: "Feeds" }).click();
  await expect(phone.getByRole("menuitem")).toHaveText(["Feeds", "Trending"]);
  await phone.keyboard.press("Escape");
  await phone.getByRole("radio", { name: "Directory" }).click();
  await phone.waitForURL("**/directory");
  await phone.getByRole("radio", { name: "Directory" }).click();
  await expect(phone.getByRole("menuitem")).toHaveText(["Directory", "Books", "Documents", "Tags", "Folders and tags"]);
  await phone.getByRole("menuitem", { name: "Tags", exact: true }).click();
  await phone.waitForURL("**/tags");
  await expect(phone.getByRole("radio", { name: "Tags" })).toBeChecked();
});

test("a drop-down keeps the phone's keyboard away until its search is tapped", async () => {
  await phone.goto("/money/transactions/new");
  const picker = phone.getByRole("button", { name: "Category" }).first();
  await picker.tap();
  const search = phone.locator(".astryx-selector-search input");
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute("inputmode", "none");
  await search.tap();
  await expect(search).toHaveAttribute("inputmode", "search");
  await search.fill("groc");
  await phone.getByRole("option", { name: /Groceries/ }).tap();
  await expect(picker).toContainText("Groceries");
});

test("a page shared from another app is saved only when that's tapped", async () => {
  await phone.goto(`/share?${new URLSearchParams({ title: "How tides work", text: "Worth a read https://site.example/tides." })}`);
  await expect(phone.getByText("https://site.example/tides", { exact: true })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Save" })).toBeEnabled();
  await phone.goto("/share?text=no+address+here");
  await expect(phone.getByText(/There was no web address/)).toBeVisible();
  // Nothing was kept by looking.
  await phone.goto("/directory?scope=all");
  await expect(phone.getByRole("main")).toBeVisible();
  await expect(phone.getByText("How tides work")).toHaveCount(0);
});

test("New note on the app's icon opens one, once", async () => {
  await phone.goto("/directory?note=new");
  await expect(phone.getByRole("dialog")).toBeVisible();
  await expect(phone).toHaveURL(/\/directory$/);
  await phone.reload();
  await expect(phone.getByRole("main")).toBeVisible();
  await expect(phone.getByRole("dialog")).toHaveCount(0);
});

test("Study's menu fits a phone", async () => {
  await phone.goto("/study");
  const last = phone.getByRole("main").getByText("Calendar", { exact: true }).first();
  await expect(last).toBeVisible();
  const box = (await last.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test("the race goal becomes a plan, and the year adds up", async () => {
  await phone.goto("/body");
  await expect(phone.getByRole("heading", { name: "Race plan" })).toBeVisible();
  await expect(phone.getByText("47", { exact: true })).toBeVisible();
  await expect(phone.getByText(/Garmin predicts .* Keep that up/)).toBeVisible();
  await phone.goto("/home/year");
  await expect(phone.getByRole("heading", { level: 1, name: /^Your \d{4}$/ })).toBeVisible();
  for (const part of ["Your double, then and now", "Training", "Best lifts", "Money"])
    await expect(phone.getByRole("heading", { level: 2, name: part })).toBeVisible();
});

test("the world rank shows every figure behind it, and follows who it compares with", async () => {
  await phone.goto("/home");
  await phone.getByRole("link", { name: /^(Bronze|Silver|Gold) I/ }).click();
  await phone.waitForURL("**/home/rank");
  const page = phone.locator("#content");
  await expect(page.getByRole("heading", { level: 1, name: "World rank" })).toBeVisible();
  // Home says it too, until it has slid away.
  await expect(page.getByText(/^Top [\d.]+% of adults, estimated$/)).toHaveCount(1);
  // The first time, the rank arrives; after that it is simply there.
  await expect(page.locator("[data-rank-reveal=playing] canvas")).toBeVisible();
  await phone.reload();
  await expect(page.locator("[data-rank-reveal=still] img").first()).toBeVisible();
  await expect(page.getByText("Consistency, not intelligence")).toBeVisible();
  await page.getByRole("button", { name: /^Strength/ }).click();
  await expect(page.getByText("Bench press", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Next: /)).toBeVisible();

  await page.getByRole("button", { name: "Change" }).click();
  const year = page.getByLabel("Birth year");
  await year.fill("2020");
  await year.blur();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The studies only cover people from 16 to 110.")).toBeVisible();
  await year.fill("1961");
  await year.blur();
  await page.getByRole("button", { name: "Save" }).click();
  // The same figures are worth more at that age.
  await expect(page.getByText("Compared with men born in 1961")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^(Gold|Platinum|Moon)/ })).toBeVisible();
});

test("a tab doesn't download the other tabs' screens before it opens", async ({ request }) => {
  await phone.goto("/home");
  const scripts = await phone.evaluate(async () =>
    (await (await fetch("/home")).text()).match(/\/_next\/static\/chunks\/[\w.~-]+\.js/g)!,
  );
  const code = (await Promise.all([...new Set(scripts)].map(async (s) => (await request.get(s)).text()))).join("\n");
  // Words only found on Money's budgets, its bank alerts and Body's workout editor.
  for (const words of ["Match every budget", "Nothing has arrived yet", "Add an exercise"]) expect(code.includes(words), words).toBe(false);
});

test("no screen here started with an error", () => expect(errors).toEqual([]));
