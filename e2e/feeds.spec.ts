import { devices, expect, test } from "@playwright/test";
import { PASSWORD, UPLOAD_USER } from "./fixtures.mjs";

test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");
const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
test.use(phone);

test("a feed that stopped says why, and can be pointed at its new address or left", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(UPLOAD_USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home$/);

  // Where Settings > Connections leads.
  await page.goto("/feeds?fix");
  const dialog = page.getByRole("dialog", { name: "2 feeds not updating" });
  const moved = dialog.getByRole("listitem").filter({ hasText: "Harbour News" });
  await expect(moved).toContainText("The site has moved or closed this feed.");
  const busy = dialog.getByRole("listitem").filter({ hasText: "Busy Site" });
  await expect(busy).toContainText("tried again at the next update");
  await expect(busy.getByRole("button", { name: "Look for a new address" })).toHaveCount(0);

  await moved.getByRole("button", { name: "Look for a new address" }).click();
  await expect(moved).toContainText("The Verge");
  await moved.getByRole("button", { name: "Use this one" }).click();
  await expect(page.getByText("Harbour News is updating again")).toBeVisible();
  await expect(moved).toHaveCount(0);

  const last = page.getByRole("dialog", { name: "1 feed not updating" });
  await last.getByRole("button", { name: "Try again" }).click();
  await expect(last.getByRole("status")).toContainText("Still not working");
  await last.getByRole("button", { name: "Unfollow" }).click();
  await page.getByRole("dialog", { name: "Unfollow Busy Site?" }).getByRole("button", { name: "Unfollow" }).click();
  await expect(page.getByRole("dialog", { name: "Every feed is updating" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/feeds$/);
  // What the new address holds is here.
  await page.getByRole("button", { name: "Folders" }).click();
  await page.waitForURL(/folders=1/);
  await page.getByRole("button", { name: /Harbour News/ }).click();
  await expect(page.getByText("Made-up story 1").first()).toBeVisible();
});
