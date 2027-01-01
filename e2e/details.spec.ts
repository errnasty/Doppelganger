import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { NEWCOMERS, PASSWORD } from "./fixtures.mjs";

// What answers a touch: Undo, figures that roll over, rows that slide in, the tick on Save, a held tab and a pulled page.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

let page: Page;
let touch: CDPSession;
const errors: string[] = [];

/** Counts what turns up for a moment and goes again. */
const watch = () =>
  page.addInitScript(() => {
    const seen = ((window as unknown as { seen: Record<string, number> }).seen = {} as Record<string, number>);
    const wanted = { glow: ".arrival-glow", roll: "[data-rolling]", tick: "[data-saved]" };
    new MutationObserver((all) => {
      for (const m of all)
        for (const n of m.addedNodes)
          if (n instanceof Element)
            for (const [name, css] of Object.entries(wanted)) if (n.matches(css) || (name !== "glow" && n.querySelector(css))) seen[name] = (seen[name] ?? 0) + 1;
    }).observe(document, { childList: true, subtree: true });
  });
const seen = (name: string) => page.evaluate((name) => (window as unknown as { seen: Record<string, number> }).seen[name] ?? 0, name);

const tab = (name: string) => page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name });
const finger = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
  touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "UTC" });
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.stack}`));
  touch = await page.context().newCDPSession(page);
  await watch();
  await page.goto("/login");
  await page.getByLabel("Email").fill(NEWCOMERS[9].email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "Look around with sample data" }).click();
  await page.waitForURL(/\/home$/);
});
test.afterAll(() => page?.close());

const add = async (name: string, amount: string) => {
  // A mouse left over a message keeps it there, on top of the button. A finger wouldn't.
  await page.mouse.move(1, 1);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole("button", { name: "Add a payment" }).click();
  await page.waitForURL("**/money/transactions/new");
  await page.getByLabel("Amount").fill(amount);
  await page.getByLabel("Paid to").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL("**/money/transactions");
};

test("a new payment ticks, slides into its list, and moves the figures on Home", async () => {
  await expect(page.getByRole("button", { name: "Hide amounts" })).toBeVisible();
  const left = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Left to spend today" }) }).last();
  await expect(left).toContainText("$");
  const before = await left.innerText();
  await tab("Money").click();
  await page.waitForURL("**/money");
  await add("Tide pool", "13");
  // Again as the form slides away.
  expect(await seen("tick")).toBeGreaterThan(0);
  await expect(page.getByRole("link", { name: /Tide pool/ })).toBeVisible();
  await expect.poll(() => seen("glow")).toBe(1);
  // It leaves nothing behind.
  await expect(page.locator(".arrival-glow")).toHaveCount(0);
  const rolled = await seen("roll");
  await tab("Home").click();
  await page.waitForURL(/\/home$/);
  await expect.poll(() => seen("roll")).toBeGreaterThan(rolled);
  // The digits go past each other, not through.
  const digit = page.locator("#content > :not([data-leaving]) .roll-new").first();
  expect(await digit.evaluate((el) => el.getAnimations().map((a) => a.effect?.getTiming().duration))).toEqual([500]);
  await expect(page.locator("[data-rolling]")).toHaveCount(0);
  expect(await left.innerText()).not.toBe(before);
});

test("a deleted payment comes back with Undo, and so does its category", async () => {
  await page.goto("/money/transactions");
  const row = page.getByRole("link", { name: /Tide pool/ });
  await row.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/money/transactions");
  await expect(page.getByText("Payment deleted")).toBeVisible();
  await expect(row).toHaveCount(0);
  // The message is a small pill in the middle, clear of the + button.
  const pill = page.locator("[data-sonner-toast]").filter({ hasText: "Payment deleted" });
  await expect(pill).toHaveAttribute("data-mounted", "true");
  const [box, add, undo] = await Promise.all(
    [pill, page.getByRole("button", { name: "Add a payment" }), pill.getByRole("button", { name: "Undo" })].map((at) => at.boundingBox()),
  );
  expect(Math.abs(box!.x + box!.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(1);
  expect(box!.x + box!.width).toBeLessThan(add!.x);
  expect(undo!.height).toBeGreaterThanOrEqual(44);
  // Under it, a row that runs down for as long as the Undo is there.
  expect(await pill.locator("[data-content]").evaluate((el) => el.getAnimations({ subtree: true }).map((a) => a.effect?.getTiming().duration))).toContain(8000);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  await expect.poll(() => seen("glow")).toBe(1);

  const slot = page.locator(".swipe-row").filter({ hasText: "Tide pool" });
  await expect(slot).toContainText("No category");
  await slot.evaluate((el) => el.scrollTo({ left: 400 }));
  await slot.getByRole("button", { name: /^Category/ }).click();
  await page.getByRole("menuitem", { name: "Gifts & family" }).click();
  await expect(slot).toContainText("Gifts & family");
  await page.getByRole("listitem").filter({ hasText: "Now in Gifts & family" }).getByRole("button", { name: "Undo" }).click();
  await expect(slot).toContainText("No category");
});

test("a deleted workout comes back with Undo, typed or from the watch", async () => {
  await page.goto("/body/gym/new");
  await page.getByRole("button", { name: "Add an exercise" }).click();
  await page.getByRole("option").first().click();
  await page.getByLabel("Set 1 reps").last().fill("5");
  await page.getByRole("button", { name: "Save workout" }).click();
  await page.waitForURL("**/body/gym");
  await expect.poll(() => seen("glow")).toBe(1);
  const cards = page.locator("[data-row]");
  await expect(cards.first()).toBeVisible();
  // The one just typed, then one from the watch.
  for (const at of [0, 1]) {
    const card = cards.nth(at);
    const text = async () => (await card.innerText()).replace(/\s+/g, " ");
    const before = await text();
    const id = await card.getAttribute("data-row");
    await page.goto(`/body/gym/${id}/edit`);
    await page.getByRole("button", { name: "Delete workout" }).click();
    await page.waitForURL("**/body/gym");
    await expect(cards.first()).toBeVisible();
    await expect(page.locator(`[data-row="${id}"]`)).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(text).toBe(before);
  }
  // Once Undo has gone, the watch's own recording leads back to it.
  await page.goto("/body/activities?type=strength_training");
  const recording = await page.locator('a[href^="/body/activities/"]:not([href*="?"]):not([href$="upload"])').first().getAttribute("href");
  await page.goto(recording!);
  const id = (await page.getByRole("link", { name: "Edit sets" }).getAttribute("href"))!.split("/")[3];
  await page.goto(`/body/gym/${id}/edit`);
  await page.getByRole("button", { name: "Delete workout" }).click();
  await page.waitForURL("**/body/gym");
  await page.goto(recording!);
  await expect(page.getByText("Deleted from your gym log")).toBeVisible();
  await page.getByRole("button", { name: "Put it back" }).click();
  await page.waitForURL(`**/body/gym/${id}`);
  await page.goto("/body/gym");
  await expect(page.locator(`[data-row="${id}"]`)).toBeVisible();
});

test("holding a tab opens its shortcuts, and a tap still goes to it", async () => {
  await page.goto("/home");
  await page.waitForLoadState("networkidle");
  const box = (await tab("Money").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await finger("touchStart", x, y);
  const menu = page.getByRole("menu", { name: "Money shortcuts" });
  await expect(menu).toBeVisible();
  await finger("touchEnd");
  await page.waitForTimeout(300);
  await expect(menu).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/home");
  await menu.getByRole("menuitem", { name: "Add a payment" }).tap();
  await page.waitForURL("**/money/transactions/new");

  // A finger on its way somewhere else isn't holding.
  await page.goto("/home");
  await finger("touchStart", x, y);
  await finger("touchMove", x - 40, y);
  await page.waitForTimeout(600);
  await finger("touchEnd");
  await expect(menu).toHaveCount(0);

  // With the keyboard's menu key, or a mouse. Closing it leaves things as they were.
  await tab("Body").dispatchEvent("contextmenu");
  await expect(page.getByRole("menuitem", { name: "Log a workout" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(tab("Body")).toBeFocused();
  await tab("Body").tap();
  await page.waitForURL("**/body");
});

test("pulling a page down from its top asks for its latest", async () => {
  await page.goto("/money");
  await page.waitForLoadState("networkidle");
  const badge = page.locator("[data-pull]");
  let asked = 0;
  page.on("request", (r) => void (r.headers()["rsc"] && !r.headers()["next-router-prefetch"] && new URL(r.url()).pathname === "/money" && asked++));
  const pull = async (to: number) => {
    await finger("touchStart", 200, 200);
    for (let y = 210; y <= to; y += 20) await finger("touchMove", 200, y);
  };
  // Not far enough: nothing happens.
  await pull(270);
  await expect(badge).not.toHaveAttribute("data-enough");
  await finger("touchEnd");
  await expect(badge).toHaveCSS("opacity", "0");
  expect(asked).toBe(0);

  await pull(400);
  await expect(badge).toHaveAttribute("data-enough");
  // Small, so it covers little of the page.
  expect((await badge.boundingBox())!.width).toBeLessThanOrEqual(48);
  await expect(badge).toHaveCSS("opacity", "1");
  await finger("touchEnd");
  await expect.poll(() => asked).toBe(1);
  await expect(badge).toHaveCSS("opacity", "0");

  // From further down it's only scrolling.
  await page.locator("[data-scroller]").first().evaluate((el) => el.scrollTo({ top: 300 }));
  await pull(400);
  await expect(badge).toHaveCSS("opacity", "0");
  await finger("touchEnd");
});

test("with motion off, all of it still works and nothing moves", async () => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/money/transactions");
  await add("Still water", "5");
  await expect(page.getByRole("link", { name: /Still water/ })).toBeVisible();
  await page.waitForTimeout(400);
  expect([await seen("glow"), await seen("roll")]).toEqual([0, 0]);
  await page.emulateMedia({ reducedMotion: null });
});

test("nothing went wrong along the way", () => {
  expect(errors).toEqual([]);
});
