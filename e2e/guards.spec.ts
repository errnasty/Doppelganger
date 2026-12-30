import { expect, test, type Page } from "@playwright/test";
import { INBOUND_EMAIL_SECRET, PASSWORD, USER } from "./fixtures.mjs";

/** What a page, a visitor and a sender may not do, and that nothing people use is in the way. */
test.skip(!process.env.E2E_DATABASE_URL, "set E2E_DATABASE_URL to run the signed-in tests");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
}

test("the session is out of reach of anything running on a page", async ({ page }) => {
  await signIn(page);
  const kept = (await page.context().cookies()).filter((c) => /^sb-.+-auth-token/.test(c.name));
  expect(kept.length).toBeGreaterThan(0);
  for (const c of kept) expect(c).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("auth-token");
});

test("a signed-in page runs its own scripts and no others", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text());
  });
  await signIn(page);
  const numbers = new Set<string>();
  // Opened afresh, as each is then a page of its own rather than a part of the last.
  for (const path of ["/home", "/body", "/today", "/feeds", "/money", "/money/insights", "/ask", "/settings", "/directory", "/guide"]) {
    const answer = await page.goto(path);
    const policy = (await answer!.allHeaders())["content-security-policy"];
    const number = /'nonce-([^']+)'/.exec(policy)?.[1];
    if (path !== "/guide") {
      expect(policy, path).not.toMatch(/script-src[^;]*unsafe-inline/);
      expect(number, path).toBeTruthy();
      numbers.add(number!);
    }
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeAttached();
    // React is running, which it couldn't be if its scripts had been refused.
    await expect.poll(() => page.evaluate(() => Object.keys(document.querySelector("a, button")!).some((k) => k.startsWith("__react"))), { message: path }).toBe(true);
  }
  expect(numbers.size).toBe(9);
  expect(errors).toEqual([]);

  await page.goto("/money");
  const ran = await page.evaluate(async () => {
    const holder = document.createElement("div");
    holder.innerHTML = '<img src="data:," onerror="window.got = 1">';
    document.body.append(holder);
    const script = document.createElement("script");
    script.textContent = "window.got = 2";
    document.body.append(script);
    await new Promise((r) => setTimeout(r, 300));
    return (window as { got?: number }).got ?? null;
  });
  expect(ran).toBeNull();
});

test("an address that leads nowhere says so, with a way back", async ({ page }) => {
  await signIn(page);
  expect((await page.goto("/no-such-page"))!.status()).toBe(404);
  // Made at build time, so it can hold no scripts of this visit: it has to work without.
  await page.getByRole("link", { name: "Go to Doppelgänger" }).click();
  await page.waitForURL(/\/(home|welcome)/);
});

test("signing in clears what was kept of whoever used this browser before", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(async () => {
    const kept = await caches.open("sb-pages-before");
    await kept.put("/home", new Response("someone else's Home"));
  });
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
  expect(await page.evaluate(() => caches.has("sb-pages-before"))).toBe(false);
});

test("the server fetches no pictures for anyone", async ({ request }) => {
  for (const url of ["https://example.com/a.png", "/icons/app-192.png"]) {
    expect((await request.get(`/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`, { maxRedirects: 0 })).status()).toBe(404);
  }
});

test("addresses opened by a key refuse a wrong one, and more than they have room for", async ({ request }) => {
  const send = (secret: string, data: string) =>
    request.post("/api/inbound/email", { headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, data });
  expect((await send("not-the-secret-at-all", "{}")).status()).toBe(401);
  expect((await send(INBOUND_EMAIL_SECRET, JSON.stringify({ text: "x".repeat(5_100_000) }))).status()).toBe(413);
  expect((await send(INBOUND_EMAIL_SECRET, "not json")).status()).toBe(400);
  const job = await request.get("/api/cron/money", { headers: { authorization: "Bearer guess" } });
  expect(job.status()).toBe(401);
  // It says which kind of mistake it was, and nothing about the right answer.
  expect((await job.json()).diagnostic).toBe("different");
});

test("every page asks for https, and none can be framed", async ({ request }) => {
  const headers = (await request.get("/login")).headers();
  expect(headers["strict-transport-security"]).toMatch(/max-age=\d{7,}/);
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});
