import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { MONEY_USER, PASSWORD, USER } from "./fixtures.mjs";

/** The owner's dashboard: what it holds, and that nobody else gets to it. */
test.skip(!process.env.E2E_DATABASE_URL, "set E2E_DATABASE_URL to run the signed-in tests");

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
}

test("the owner sees how everyone is doing, and nothing they keep", async ({ page }) => {
  await signIn(page, USER.email);
  await page.goto("/settings?section=account");
  await expect(page.getByRole("heading", { name: "Seen by the app's owner" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Admin dashboard" })).toBeVisible();
  const person = page.getByRole("listitem").filter({ hasText: "Bo" });
  await person.locator("summary").click();
  for (const label of ["Connections", "Errors in 30 days", "Weeks active"]) await expect(person.getByText(label, { exact: true })).toBeVisible();
  // They aren't one of their own users.
  await expect(page.getByRole("listitem").filter({ hasText: /^Ada/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Tabs used this week" })).toBeVisible();
});

test("nobody else can open it, and they can read what's on it and leave the totals", async ({ page }) => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1, connection: { search_path: "app,public" } });
  const tabs = async () => (await sql`select tabs from visits where user_id = ${MONEY_USER.id}`).flatMap((r) => r.tabs as string[]);
  try {
    await signIn(page, MONEY_USER.email);
    await expect.poll(tabs).toContain("home");
    await page.goto("/settings/admin");
    await expect(page.getByText("This page doesn't exist")).toBeVisible();
    await expect(page.getByText("Weeks active")).toHaveCount(0);

    await page.goto("/settings?section=account");
    await expect(page.getByRole("link", { name: "Open dashboard" })).toHaveCount(0);
    await expect(page.getByText("never shows your notes")).toBeVisible();
    const counted = page.getByRole("switch", { name: "Count me in the tab totals" });
    await expect(counted).toBeChecked();
    await counted.click();
    await expect.poll(tabs).toEqual([]);
    await page.reload();
    await expect(counted).not.toBeChecked();
    await counted.click();
    await expect.poll(async () => (await sql`select settings->'countTabs' as on from user_settings where user_id = ${MONEY_USER.id}`)[0].on).toBe(true);
  } finally {
    await sql.end();
  }
});

test("a visit is only taken from someone signed in, for a tab the app has", async ({ page, request }) => {
  expect((await request.post("/api/visit", { data: { tab: "home" } })).status()).toBe(401);
  await signIn(page, USER.email);
  const send = (data: object) => page.evaluate((body) => fetch("/api/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.status), data);
  expect(await send({ tab: "home", userId: MONEY_USER.id })).toBe(400);
  expect(await send({ tab: "secrets" })).toBe(400);
  expect(await send({ tab: "home" })).toBe(204);
});

test("a visit counts for the week it is where the person is", async ({ browser }) => {
  // Sunday evening in Los Angeles, when it's Monday already by UTC.
  const page = await (await browser.newContext({ timezoneId: "America/Los_Angeles" })).newPage();
  await signIn(page, USER.email);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("visit.v1")).forEach((k) => localStorage.removeItem(k)));
  await page.clock.setFixedTime("2026-12-28T03:00:00Z");
  await page.goto("/body");
  const kept = () => page.evaluate(() => Object.entries(localStorage).find(([k]) => k.includes("visit.v1"))?.[1]);
  await expect.poll(kept, { timeout: 15_000 }).toContain("2026-12-21");
  await page.context().close();
});
