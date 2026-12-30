import { devices, expect, test } from "@playwright/test";
import { PASSWORD, USER } from "./fixtures.mjs";

test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");
const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
test.use(phone);

test("a bug can be reported from any screen, with a picture, and marked as fixed", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home$/);
  await page.goto("/body");
  const picture = await page.screenshot();

  const open = async () => {
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Send feedback" }).click();
  };
  const form = page.getByRole("dialog", { name: "Send feedback" });
  await open();
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toHaveText("Say what it's about first.");
  await form.getByLabel("What went wrong?").fill("The chart is empty");
  await form.locator("input[type=file]").setInputFiles({ name: "screen.png", mimeType: "image/png", buffer: picture });
  await expect(form.getByRole("img", { name: "The picture you're sending" })).toBeVisible();

  // Closed by accident, nothing is lost. Nor when it can't be sent.
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await open();
  await expect(form.getByLabel("What went wrong?")).toHaveValue("The chart is empty");
  await page.route("**/api/feedback", (route) => route.abort());
  await form.getByRole("button", { name: "Send" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(form.getByLabel("What went wrong?")).toHaveValue("The chart is empty");
  await page.unroute("**/api/feedback");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Bug reported. Thank you")).toBeVisible();

  // This person owns the app, so they also say what became of it.
  await page.goto("/settings/feedback");
  const report = page.getByRole("listitem").filter({ hasText: "The chart is empty" });
  await expect(report).toContainText("Sent");
  await report.getByRole("button", { name: "Show the picture larger" }).click();
  await expect.poll(() => report.locator("button img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(300);

  await page.getByRole("button", { name: "Make a key", exact: true }).click();
  const key = await page.locator("code").innerText();
  const read = await request.get("/api/inbound/feedback", { headers: { authorization: `Bearer ${key}` } });
  expect((await read.json()).reports).toEqual(expect.arrayContaining([expect.objectContaining({ said: "The chart is empty", screen: "/body", hasPicture: true })]));

  await report.getByRole("button", { name: "Mark as fixed" }).click();
  await expect(report).toContainText("Fixed");
});
