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
  await expect(main.getByRole("link", { name: "Connect Garmin, Apple Health or Strava" })).toBeVisible();
  await page.goto("/body");
  await main.getByRole("link", { name: /Strava or another app/ }).click();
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
  await expect(page.getByText("Needs a watch")).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect Garmin, Apple Health or Strava" })).toHaveCount(0);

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

/** What the Health app exports: years of single measurements, and each route beside them. */
async function healthExport() {
  const zip = new JSZip();
  const at = (time: string) => `startDate="2026-11-05 ${time} +0000" endDate="2026-11-05 ${time} +0000"`;
  const slept = (stage: string, from: string, to: string) =>
    `<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" startDate="2026-11-05 ${from} +0000" endDate="2026-11-05 ${to} +0000" value="HKCategoryValueSleepAnalysis${stage}"/>`;
  zip.file(
    "apple_health_export/export.xml",
    `<?xml version="1.0"?><HealthData locale="en_SG">
      <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Watch" unit="count/min" ${at("07:00:00")} value="51"/>
      <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" ${at("08:00:00")} value="4000"/>
      ${slept("AsleepCore", "00:00:00", "05:00:00")} ${slept("AsleepREM", "05:00:00", "07:00:00")}
      <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" startDate="2026-11-05 18:00:00 +0000" endDate="2026-11-05 18:30:00 +0000">
        <WorkoutRoute><FileReference path="/workout-routes/route_1.gpx"/></WorkoutRoute>
      </Workout>
      <Workout workoutActivityType="HKWorkoutActivityTypeYoga" duration="20" durationUnit="min" startDate="2026-11-06 18:00:00 +0000" endDate="2026-11-06 18:20:00 +0000"/>
    </HealthData>`,
  );
  zip.file("apple_health_export/export_cda.xml", "<ClinicalDocument/>");
  zip.file("apple_health_export/workout-routes/route_1.gpx", '<gpx><trkpt lat="1.3" lon="103.8"><time>2026-11-05T18:00:00Z</time></trkpt></gpx>');
  return { name: "export.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }) };
}

test("an Apple Health export brings its workouts, days and nights", async () => {
  await page.goto("/body");
  await page.getByRole("main").getByRole("link", { name: "Upload", exact: true }).click();
  await page.waitForURL("**/body/activities/upload");
  await page.getByRole("link", { name: "Set up Apple Health" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Apple Health" })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles(await healthExport());
  await expect(page.getByText("2 activities to add")).toBeVisible();
  await expect(page.getByText("1 day of resting heart rate and steps, and 1 night of sleep, since 5 Nov 2026.")).toBeVisible();
  await page.getByRole("button", { name: "Add to Body" }).click();
  await expect(page.getByText("Added 2 activities and your health figures")).toBeVisible();
});

test("an iPhone sends by itself with a key, until it's disconnected", async ({ request }) => {
  await page.goto("/body/apple-health");
  await page.getByRole("button", { name: "Set up my iPhone" }).click();
  await expect(page.getByText("Waiting for your iPhone")).toBeVisible();
  // On the iPhone, a button fills in the app that sends.
  await page.getByRole("list", { name: "Setting up your iPhone" }).getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("link", { name: "Fill in daily figures" })).toHaveAttribute("href", /^com\.HealthExport:\/\/automation\?url=http.*Bearer%20/);
  await page.getByRole("button", { name: "By hand, or with a Shortcut" }).click();
  const byHand = page.getByRole("region", { name: "By hand" });
  await expect(byHand.locator("code")).toHaveCount(2);
  const [address, key] = await byHand.locator("code").allTextContents();
  const send = (data: unknown, headers = { Authorization: key! }) => request.post(address!, { data, headers });

  expect((await send({ steps: 9000 }, { Authorization: "Bearer not-a-real-key-at-all" })).status()).toBe(401);
  const bad = await send({ hello: "there" });
  expect(bad.status()).toBe(422);
  const good = await send({ data: { metrics: [{ name: "step_count", units: "count", data: [{ date: "2026-11-07 00:00:00 +0000", qty: 9000 }] }] } });
  expect(await good.json()).toEqual({ ok: true, days: 1, nights: 0, workouts: 0 });

  await page.reload();
  await expect(page.getByText(/^Last received /)).toBeVisible();
  await expect(page.getByText(key!)).toHaveCount(0);
  // A tap in the page's first instant isn't heard yet.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Set up my iPhone" })).toBeVisible();
  expect((await send({ steps: 9000 })).status()).toBe(401);
  expect(errors).toEqual([]);
});
