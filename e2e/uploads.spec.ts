import JSZip from "jszip";
import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, UPLOAD_USER } from "./fixtures.mjs";

// Someone without a Garmin watch, from an empty Body to one filled from Strava's
// own export and back. In order: each step needs the last.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");
test.use({ timezoneId: "UTC" });

let page: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ timezoneId: "UTC" });
  page.on("pageerror", (e) => errors.push(String(e.stack)));
  await page.goto("/login");
  await page.getByLabel("Email").fill(UPLOAD_USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home$/);
});
test.afterAll(() => page.close());

/** What Strava sends: a list of everything, and a recording for some of it. */
async function stravaExport() {
  const zip = new JSZip();
  zip.file(
    "activities.csv",
    [
      "Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Filename,Elapsed Time,Moving Time,Distance",
      '1,"Nov 2, 2026, 10:00:00 PM",Evening Run,Run,,1800,6.00,,activities/11.gpx,1800,1790,6002.5',
      '2,"Nov 3, 2026, 9:05:00 AM",Leg day,Weight Training,,3600,0,,,3600,3600,0',
      '3,"Nov 4, 2026, 9:00:00 AM",Broken Ride,Ride,,5400,30.1,,activities/12.gpx,5400,5300,30100',
    ].join("\n"),
  );
  zip.file("activities/11.gpx", '<gpx><trkpt lat="1.3" lon="103.8"><time>2026-11-02T22:00:00Z</time></trkpt></gpx>');
  zip.file("activities/12.gpx", "this got cut off");
  zip.file("media/photo.jpg", "a photo");
  return { name: "export_1.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}
const choose = async () => page.locator('input[type="file"]').setInputFiles(await stravaExport());

test("Home and Body say what to do without a watch", async () => {
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Connect Garmin or upload activities" })).toBeVisible();
  await page.goto("/body");
  await main.getByRole("link", { name: "Upload activities from Strava or another app" }).click();
  await page.waitForURL("**/body/activities/upload");
  await expect(page.getByRole("heading", { level: 1, name: "Upload activities" })).toBeVisible();
});

test("a Strava export goes in as it is, and says what it couldn't read", async () => {
  await choose();
  await page.getByRole("button", { name: "Add 3 activities" }).click();
  await expect(page.getByText("Added 2 activities")).toBeVisible();
  await expect(page.getByText("1 file couldn't be read")).toBeVisible();
  await expect(page.getByText("Broken Ride: This isn't a FIT, GPX or TCX file.")).toBeVisible();

  await page.getByRole("link", { name: "See your activities" }).click();
  await page.waitForURL("**/body/activities");
  await expect(page.getByText("Evening Run")).toBeVisible();
  await expect(page.getByText("Leg day")).toBeVisible();
});

test("the same export again adds nothing twice", async () => {
  await page.getByRole("link", { name: "Upload", exact: true }).click();
  await page.waitForURL("**/body/activities/upload");
  await choose();
  await expect(page.getByText("2 are already in Body")).toBeVisible();
  await page.getByRole("button", { name: "Choose something else" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") });
  await expect(page.getByText("Not an activity file: photo.jpg.")).toBeVisible();
});

test("Home stops asking for a watch, and an upload can be taken back", async () => {
  await page.goto("/home");
  await expect(page.getByText("Needs a Garmin watch")).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect Garmin or upload activities" })).toHaveCount(0);

  await page.goto("/body/activities");
  await page.getByRole("link", { name: /Evening Run/ }).click();
  await page.waitForURL("**/body/activities/file-*");
  await expect(page.getByRole("heading", { level: 1, name: "Evening Run" })).toBeVisible();
  await page.getByRole("button", { name: "Delete activity" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForURL("**/body/activities");
  await expect(page.getByText("Leg day")).toBeVisible();
  await expect(page.getByText("Evening Run")).toHaveCount(0);
  expect(errors).toEqual([]);
});
