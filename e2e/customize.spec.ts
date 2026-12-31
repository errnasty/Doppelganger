import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { LOOK_USER, PASSWORD } from "./fixtures.mjs";

// One person making the app their own. In order: each step builds on the last.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

async function signIn(browser: Browser, options = {}) {
  const page = await browser.newPage(options);
  await page.goto("/login");
  await page.getByLabel("Email").fill(LOOK_USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(home|feeds)/);
  return page;
}

let page: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  page = await signIn(browser);
  page.on("pageerror", (e) => errors.push(String(e.stack)));
});
test.afterAll(() => page?.close());

const html = (p = page) => p.locator("html");
const token = (name: string, p = page) => p.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const menu = (p = page) => p.getByRole("navigation", { name: "Main" }).first();
/** Reaches the account, not only this browser. */
const saved = (change: () => Promise<unknown>) =>
  Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/preferences") && r.ok()), change()]);

test("a look changes the whole app at once and stays after a reload, from the first paint", async () => {
  await page.goto("/settings");
  const before = await token("--brand");
  await saved(async () => {
    await page.getByRole("button", { name: "Ocean" }).click();
    await page.getByRole("radio", { name: "Dark" }).click();
    await page.getByRole("radio", { name: "Compact" }).click();
  });
  await expect(html()).toHaveAttribute("data-palette", "ocean");
  await expect(html()).toHaveClass(/dark/);
  expect(await token("--brand")).not.toBe(before);

  // Every look <html> has from the moment there's a body to paint.
  await page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    new MutationObserver(() => {
      if (!document.querySelector("main, h1")) return;
      const { dataset, classList } = document.documentElement;
      const now = `${dataset.palette} ${dataset.density} ${classList.contains("dark") ? "dark" : "light"}`;
      if (seen.at(-1) !== now) seen.push(now);
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["ocean compact dark"]);
});

test("another device gets it with the account", async ({ browser }) => {
  const other = await signIn(browser);
  await expect(html(other)).toHaveAttribute("data-palette", "ocean");
  await expect(html(other)).toHaveClass(/dark/);
  await other.close();
});

test("an accent of one's own is made readable", async () => {
  await page.goto("/settings?section=appearance&setting=accent");
  await page.getByLabel("Your own").fill("#101010");
  await expect(html()).toHaveAttribute("data-accent", "custom");
  // Near black on black would be unreadable, so it's lightened.
  const lightness = Number((await token("--brand")).split(" ")[2].replace("%", ""));
  expect(lightness).toBeGreaterThan(45);
  await page.getByRole("button", { name: "From the colours" }).click();
  await expect(html()).toHaveAttribute("data-accent", "palette");

  // Picked while the app is still starting, as on a slow phone.
  const slow = await page.context().newCDPSession(page);
  await slow.send("Emulation.setCPUThrottlingRate", { rate: 8 });
  await page.goto("/settings?section=appearance&setting=accent", { waitUntil: "commit" });
  await page.getByLabel("Your own").fill("#c02020");
  await expect(html()).toHaveAttribute("data-accent", "custom", { timeout: 15_000 });
  await slow.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await slow.detach();
  await page.getByRole("button", { name: "From the colours" }).click();
  await expect(html()).toHaveAttribute("data-accent", "palette");
});

test("each tab has its own colour, unless that's turned off", async () => {
  const accent = async (path: string) => {
    await page.goto(path);
    return page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--brand").trim());
  };
  const paths = ["/home", "/body", "/study", "/money", "/ask"];
  const each: string[] = [];
  for (const path of paths) each.push(await accent(path));
  expect(new Set(each).size).toBe(5);
  // It follows a tap on another tab, and Settings goes back to the app's own.
  await menu().getByRole("link", { name: "Body", exact: true }).click();
  await page.waitForURL(/\/body$/);
  await expect(html()).toHaveAttribute("data-tab", "body");
  expect(await accent("/settings?section=appearance&setting=tab-colours")).toBe(each[0]);

  // A tap in the page's first instant isn't heard yet.
  await page.waitForLoadState("networkidle");
  await saved(() => page.getByRole("switch", { name: "Tab colours" }).click());
  for (const path of paths) expect(await accent(path)).toBe(each[0]);
  await page.goto("/settings?section=appearance&setting=tab-colours");
  await page.waitForLoadState("networkidle");
  await saved(() => page.getByRole("switch", { name: "Tab colours" }).click());
  expect(await accent("/money")).toBe(each[3]);
});

test("symbol art draws itself, comes to rest and can be turned off", async () => {
  const picture = page.locator("canvas[data-symbols]");
  const drawn = () => picture.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const marks = () =>
    picture.evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3 && v > 0).length);
  await page.goto("/money/transactions");
  await expect.poll(marks).toBeGreaterThan(500);
  const early = await drawn();
  await page.waitForTimeout(6000);
  const late = await drawn();
  expect(late).not.toBe(early);
  // Finished: it doesn't go on using the phone's battery.
  await page.waitForTimeout(400);
  expect(await drawn()).toBe(late);

  await page.goto("/settings?section=appearance");
  await saved(() => page.getByRole("switch", { name: "Symbol art" }).click());
  await page.goto("/money/transactions");
  await expect(page.getByRole("heading", { name: "Your payments go here" })).toBeVisible();
  await expect(picture).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-symbols", "off");
  // Waiting is a turning ring again.
  const ring = () =>
    page.evaluate(() => {
      const at = document.body.appendChild(Object.assign(document.createElement("span"), { className: "waiting h-4 w-4", innerHTML: "<svg></svg>" }));
      const shown = getComputedStyle(at.firstElementChild!).display !== "none";
      at.remove();
      return shown;
    });
  expect(await ring()).toBe(true);
  await page.goto("/settings?section=appearance");
  await saved(() => page.getByRole("switch", { name: "Symbol art" }).click());
});

test("tabs can be moved and left out, with the keyboard too", async () => {
  await page.goto("/settings?section=layout");
  await page.getByRole("switch", { name: "Show Money" }).click();
  await expect(menu().getByRole("link", { name: "Money" })).toHaveCount(0);
  const handle = page.getByRole("button", { name: /(Move|Reorder).*Ask|Ask.*(Move|Reorder)/i }).first();
  await handle.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await saved(() => page.keyboard.press("Enter"));
  const names = await menu().getByRole("link").allInnerTexts();
  const at = (name: string) => names.findIndex((n) => n.trim().startsWith(name));
  expect(at("Ask")).toBeGreaterThan(-1);
  expect(at("Ask")).toBeLessThan(at("Mind"));
});

test("the app opens where it was told to", async () => {
  await page.goto("/settings?section=layout&setting=start");
  await page.getByRole("combobox", { name: "Open the app on" }).click();
  await saved(() => page.getByRole("option", { name: "Feeds" }).click());
  await page.goto("/");
  await page.waitForURL(/\/feeds/);
});

test("Home shows only the sections that were kept", async () => {
  const levels = page.getByRole("heading", { name: "Next levels" });
  await page.goto("/home");
  await expect(levels).toBeVisible();
  await page.goto("/settings?section=home");
  await saved(() => page.getByRole("switch", { name: "Show Next levels" }).click());
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(levels).toHaveCount(0);
});

test("a shortcut can be changed, and one that's taken is refused", async () => {
  await page.goto("/settings?section=shortcuts");
  const record = (label: string) => page.getByRole("button", { name: `Change the keys for ${label}`, exact: true });
  await record("Next density").click();
  await page.keyboard.press("c");
  await expect(page.getByRole("alert").filter({ hasText: "New note" })).toBeVisible();
  await record("Next density").click();
  await page.keyboard.press("y");
  await expect(record("Next density")).toHaveText("Y");
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("y");
  await expect(html()).toHaveAttribute("data-density", "comfortable");
});

test("the search window changes settings on the spot, and finds the rest", async () => {
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search and go to" }).or(page.getByRole("textbox", { name: "Search and go to" }));
  await box.fill("switch to light");
  await page.keyboard.press("Enter");
  await expect(html()).not.toHaveClass(/dark/);
  await box.fill("forest");
  await page.keyboard.press("Enter");
  await expect(html()).toHaveAttribute("data-palette", "forest");
  await expect(page.getByText("On now")).toBeVisible();
  await box.fill("hotkeys");
  await page.getByRole("dialog").getByText("Keyboard shortcuts", { exact: true }).click();
  await page.waitForURL(/section=shortcuts&setting=keys/);
});

test("searching Settings finds one by another word for it", async () => {
  await page.goto("/settings");
  const search = page.getByRole("searchbox", { name: "Search settings" });
  await search.fill("zoom");
  await expect(page.getByRole("slider", { name: "Text size" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "1 setting found" })).toBeVisible();
  await search.fill("zebra");
  await expect(page.getByText("Nothing here matches")).toBeVisible();
});

test("messages to the phone are turned on one by one, with a time where there is one", async () => {
  // A test browser has no push service to sign up with.
  await page.addInitScript(() => {
    let on = false;
    const made = {
      toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/e2e", keys: { p256dh: "key", auth: "auth" } }),
      unsubscribe: async () => true,
    };
    PushManager.prototype.getSubscription = async () => (on ? (made as unknown as PushSubscription) : null);
    PushManager.prototype.subscribe = async () => ((on = true), made as unknown as PushSubscription);
    Notification.requestPermission = async () => "granted";
  });
  await page.goto("/settings?section=notifications");
  const morning = page.getByRole("switch", { name: "Morning" });
  await expect(morning).toBeEnabled();
  await morning.click();
  await expect(page.getByRole("combobox", { name: "Morning at" })).toContainText("8:30");
  await page.getByRole("switch", { name: "Your week" }).click();
  await expect(page.getByRole("switch", { name: "Your week" })).toBeChecked();
  await expect(page.getByText("This device isn't set up for them.")).toHaveCount(0);
  await page.reload();
  await expect(morning).toBeChecked();
  await expect(page.getByRole("switch", { name: "Your week" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "After training" })).not.toBeChecked();
  await morning.click();
  await expect(page.getByRole("combobox", { name: "Morning at" })).toHaveCount(0);
  await page.getByRole("switch", { name: "Your week" }).click();
  await expect(page.getByRole("switch", { name: "Your week" })).not.toBeChecked();
});

test("settings go out as a file, back to the defaults and in again", async () => {
  await page.goto("/settings?section=backup");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
  const file = readFileSync(await download.path(), "utf8");
  expect(JSON.parse(file).preferences.appearance.palette).toBe("forest");

  await page.getByRole("button", { name: "Reset everything" }).click();
  await expect(html()).toHaveAttribute("data-palette", "parchment");
  await expect(menu().getByRole("link", { name: "Money" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(html()).toHaveAttribute("data-palette", "forest");
  await page.getByRole("button", { name: "Reset everything" }).click();

  const choose = (name: string, text: string) =>
    page.getByLabel("Settings file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  await choose("other.json", "{}");
  await expect(page.getByText("That file isn't a settings file.")).toBeVisible();
  await saved(() => choose("mine.json", file));
  await expect(html()).toHaveAttribute("data-palette", "forest");
});

test("one section goes back on its own", async () => {
  await page.goto("/settings?section=appearance");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(html()).toHaveAttribute("data-palette", "parchment");
  await expect(page.getByRole("button", { name: "Reset", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Layout" }).click();
  await expect(page.getByRole("switch", { name: "Show Money" })).not.toBeChecked();
});

test("it all works on a phone, at the largest and roomiest", async ({ browser }) => {
  const phone = await signIn(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.goto("/settings");
  await phone.getByRole("radio", { name: "Spacious" }).click();
  await phone.getByRole("slider", { name: "Text size" }).focus();
  await phone.keyboard.press("End");
  await expect(html(phone)).toHaveCSS("font-size", "20.8px");
  const cutNames = () =>
    phone.locator(".section-tabs").evaluateAll((all) =>
      all.flatMap((tabs) => [...tabs.querySelectorAll("span")]).filter((e) => e.scrollWidth > e.clientWidth && e.clientWidth > 1).map((e) => e.textContent),
    );
  for (const path of ["/settings", "/settings?section=layout", "/settings?section=shortcuts", "/home", "/body", "/feeds", "/ask"]) {
    await phone.goto(path);
    await expect(phone.getByRole("heading", { level: 1 }).first()).toBeAttached();
    const over = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over, path).toBeLessThanOrEqual(0);
    expect(await cutNames(), path).toEqual([]);
  }
  // The longest names, each with the arrow of a list, on a narrow phone.
  await phone.setViewportSize({ width: 340, height: 700 });
  for (const path of ["/documents", "/feeds?view=all&sort=trending", "/money"]) {
    await phone.goto(path);
    await expect(phone.locator(".section-tabs")).toBeVisible();
    await phone.evaluate(() => document.fonts.ready);
    expect(await cutNames(), path).toEqual([]);
  }
  await phone.close();
});

test("nothing went wrong on the way", () => {
  expect(errors).toEqual([]);
});
