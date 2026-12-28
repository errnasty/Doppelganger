import { test, expect, type Page } from "@playwright/test";
import { USER } from "./fixtures.mjs";

/**
 * Unauthenticated smoke: catches the failure classes that unit tests and
 * `curl` can't — broken hydration (client-rendered pages stay blank), CSP
 * violations (surface as console errors), middleware regressions on PWA
 * assets. Nothing here signs in or touches the database.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  return errors;
}

// Failed loads of outside resources (fonts) are network noise. Anything else
// (CSP refusals, hydration crashes) is a bug.
function realErrors(errors: string[]): string[] {
  return errors.filter(
    (e) =>
      !e.includes("Failed to load resource") &&
      !e.includes("net::ERR"),
  );
}

test("unauthenticated /today redirects to /login", async ({ page }) => {
  // "/" is intentionally public (the marketing landing page — see the
  // isAuthRoute comment in src/lib/supabase/middleware.ts), so exercise the
  // redirect against an actual protected route instead.
  await page.goto("/today");
  await page.waitForURL("**/login**");
  expect(new URL(page.url()).pathname).toBe("/login");
});

test("nobody gets in by saying who they are", async ({ request }) => {
  const user = { ...USER, aud: "authenticated" };
  const body = Buffer.from(JSON.stringify(user)).toString("base64url");
  const claims = [encodeURIComponent(JSON.stringify(user)), body, `${body}.${"A".repeat(43)}`];
  const paths = ["/", "/home", "/home/skills/x.png", "/money/investments/x.svg", "/body/gym/x.jpg", "/api/directory/x.png", "/api/jobs/x.ico", "/x.png", "/sw.js/x"];
  for (const claim of claims) {
    for (const path of paths) {
      const answer = await request.get(path, { headers: { "x-sb-verified-user": claim }, maxRedirects: 0 });
      const said = await answer.text();
      expect(said, path).not.toContain(USER.id);
      if (path.length > 1) expect([307, 401, 404], `${path} answered ${answer.status()}`).toContain(answer.status());
    }
  }
});

test("unauthenticated / shows the marketing landing page (no redirect)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("the front page draws its streams, clear of the words, and can be paused", async ({ page }) => {
  const errors = collectErrors(page);
  for (const [width, height] of [[1280, 800], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const art = page.locator("canvas[data-symbols=streams]");
    /** How many of the canvas's pixels are drawn on, in the whole of it or behind an element. */
    const drawn = (behind?: string) =>
      art.evaluate((canvas: HTMLCanvasElement, selector) => {
        const own = canvas.getBoundingClientRect();
        const box = selector ? document.querySelector(selector)!.getBoundingClientRect() : own;
        const scale = canvas.width / own.width;
        const { data } = canvas.getContext("2d")!.getImageData((box.left - own.left) * scale, (box.top - own.top) * scale, box.width * scale, box.height * scale);
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
        return count;
      }, behind);
    await expect.poll(() => drawn("[data-mark]")).toBeGreaterThan(1000);
    await expect.poll(() => drawn()).toBeGreaterThan(5000);
    expect(await drawn("h1 + p"), `${width}px`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  // Words come in along the streams, on a computer and on a phone.
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const word = page.locator("canvas[data-symbols=streams] + div span").filter({ hasText: "Ran 8.2 km" });
    const across = () => word.evaluate((el) => (Number(getComputedStyle(el).opacity) > 0.3 ? el.getBoundingClientRect().left : null));
    await expect.poll(across, { timeout: 15_000 }).not.toBeNull();
    const before = await across();
    await expect.poll(across).not.toBe(before);
  }
  await page.getByRole("button", { name: "Pause the animation" }).click();
  await expect(page.getByRole("button", { name: "Play the animation" })).toBeVisible();
  const picture = () => page.locator("canvas[data-symbols=streams]").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await picture();
  await page.waitForTimeout(400);
  expect(await picture()).toBe(before);
  expect(realErrors(errors)).toEqual([]);
});

test("/login hydrates and renders the form (no CSP/hydration errors)", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/login");
  // The page is fully client-rendered behind Suspense — the form appearing
  // proves the JS chunks loaded AND executed under the CSP.
  await expect(page.getByLabel("Email")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByLabel("Password")).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});

test("each sign-in page has one main heading", async ({ page }) => {
  for (const path of ["/login", "/signup", "/forgot-password", "/reset-password"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
  }
});

test("an expired reset link says so, without naming the server's own address", async ({ page, request }) => {
  const res = await request.get("/auth/callback", { maxRedirects: 0 });
  expect(res.headers().location).toBe("/login?error=auth_callback_failed");
  await page.goto("/auth/callback");
  await expect(page.getByText("That link has expired or was already used.")).toBeVisible();
});

test("signing in before the page is ready keeps what was typed", async ({ page }) => {
  await page.route("**/_next/static/chunks/**", async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await page.goto("/login", { waitUntil: "commit" });
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("someone@example.com");
});

test("/signup hydrates and renders the form", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/signup");
  await expect(page.getByLabel("Email")).toBeVisible({ timeout: 10_000 });
  expect(realErrors(errors)).toEqual([]);
});

test("a reset link that no longer works offers a new one", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
  await page.getByRole("link", { name: "Get a new link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("signing up says what to fix beside each field", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByLabel("Confirm password").fill("different");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByText("This doesn't match the password above.")).toBeVisible();
});

test("PWA assets are served without auth redirects", async ({ request }) => {
  for (const theme of ["light", "dark"]) {
    const manifest = await request.get(`/manifest-${theme}.webmanifest`);
    expect(manifest.status()).toBe(200);
    expect(manifest.headers()["content-type"]).toContain("manifest");
    for (const icon of (await manifest.json()).icons) expect((await request.get(icon.src)).status()).toBe(200);
  }

  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(await sw.text()).toContain("sb-static-");
});

test("the icons follow the theme, on every page", async ({ page }) => {
  const icons = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')].map((l) => l.getAttribute("href")!),
    );
  const all = (theme: string) =>
    expect.poll(async () => { const got = await icons(); return got.length >= 6 && got.every((h) => h.includes(`-${theme}.`)); }).toBe(true);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await all("dark");
  // A theme picked in the app wins over the device's.
  await page.getByRole("button", { name: /theme|light|dark/i }).first().click();
  await all("light");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await page.waitForURL("**/login");
  await all("light");
});

test("security headers are present", async ({ request }) => {
  const res = await request.get("/login");
  const headers = res.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
});

test("/api/cron rejects without secret", async ({ request }) => {
  const res = await request.get("/api/cron/sync-feeds");
  expect(res.status()).toBe(401);
});
