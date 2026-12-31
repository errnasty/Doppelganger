// Takes the pictures of the tour (src/modules/start/shots) from the running app,
// on a phone and on a computer, light and dark, always of the made-up person in
// the sample. Run it again whenever a screen in them has changed:
//
//   TOUR_EMAIL=… TOUR_PASSWORD=… node scripts/tour-shots.mjs http://localhost:3000
//
// The account's sample is opened anew for every pass, which empties it.
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { LESSON_IDS, LESSONS, locate } from "../src/modules/start/lessons.ts";

const [base = "http://localhost:3000"] = process.argv.slice(2);
const { TOUR_EMAIL, TOUR_PASSWORD } = process.env;
if (!TOUR_EMAIL || !TOUR_PASSWORD) throw new Error("Set TOUR_EMAIL and TOUR_PASSWORD");
const out = new URL("../src/modules/start/shots/", import.meta.url).pathname;

const SCREENS = {
  // Short, so that what belongs together fits in one picture.
  phone: { viewport: { width: 390, height: 540 }, hasTouch: true, isMobile: true },
  wide: { viewport: { width: 1280, height: 800 } },
};
const TYPED = { skill: "Guitar", note: "Chords I learned today: G, C and D", ask: "How was my week?", search: "Spanish" };
/** What a picture shows at least, in the page's own pixels, and how much of it goes in the file. */
const [WIDTH, HEIGHT, PIXELS] = [360, 270, 576];
const pin = `window.locate = ${locate.toString()}`;

async function pass(browser, device, theme) {
  const page = await (await browser.newContext({ ...SCREENS[device], deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", timezoneId: "Asia/Singapore" })).newPage();
  await page.addInitScript(pin);
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(TOUR_EMAIL);
  await page.getByLabel("Password").fill(TOUR_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(home|welcome)/);
  const leave = page.getByRole("complementary", { name: "Sample data" }).getByRole("button", { name: "Use my own data" });
  await page.waitForLoadState("networkidle");
  if (await leave.count()) {
    await leave.click();
    await page.waitForURL(/\/(home|welcome)/);
  }
  await page.goto(`${base}/welcome?again=1`);
  await page.getByRole("button", { name: "Look around with sample data" }).click();
  await page.waitForURL(/\/home$/);
  await page.waitForTimeout(1500);
  // The pictures are of the app, without the picture guide or the sample's bar in them.
  await page.getByRole("button", { name: "Hide the getting-started guide" }).click();
  await page.waitForTimeout(800);

  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: 'aside[aria-label="Sample data"], [data-sonner-toaster] { display: none !important }' }))));

  const taken = {};
  for (const id of LESSON_IDS) {
    const { start, steps, shots } = LESSONS[id];
    const last = Math.max(...shots.flat());
    await page.goto(base + start);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(900);
    taken[id] = [];
    let marks = [];
    for (let i = 0; i <= last; i++) {
      const step = steps[i];
      if (step.only && step.only !== device) continue;
      await page.waitForFunction((find) => window.locate(find), step.find, { timeout: 20_000 }).catch(() => {
        throw new Error(`${id}, step ${i + 1} (${step.tag}): not on the ${device} at ${page.url()}`);
      });
      await page.waitForTimeout(500);
      await page.evaluate((find) => window.locate(find).scrollIntoView({ block: "center" }), step.find);
      const el = (await page.evaluateHandle((find) => window.locate(find), step.find)).asElement();
      const act = id !== "tabs" && step.by !== "see";
      const shot = shots.findIndex((s) => s.includes(i));
      const closes = shot >= 0 && shots[shot].filter((n) => !steps[n].only || steps[n].only === device).at(-1) === i;
      if (step.by === "type") {
        await el.click();
        await page.keyboard.type(TYPED[id]);
        await page.waitForTimeout(id === "search" ? 1500 : 300);
      }
      if (shot >= 0) marks.push({ n: i + 1, el });
      if (closes) {
        taken[id][shot] = await take(page, `${id}-${shot + 1}-${device}-${theme}`, marks);
        marks = [];
      }
      // Half an hour, of the times to pick from.
      if (act && step.by === "tap" && i < last) await ((await el.$("button:nth-of-type(3)")) ?? el).click();
    }
  }
  await page.context().close();
  return taken;
}

/** The part of the screen around what's ringed, always four wide to three high. */
async function take(page, name, marks) {
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.waitForTimeout(250);
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const { n, el } of marks) {
    const b = await el.boundingBox();
    // As far as it can be seen: a long list runs on below the screen.
    const [l, t, r, d] = [Math.max(4, b.x - 5), Math.max(4, b.y - 5), Math.min(width - 4, b.x + b.width + 5), Math.min(height - 4, b.y + b.height + 5)];
    boxes.push({ n, l, t, r, d });
  }
  const [l, t, r, d] = [Math.min(...boxes.map((b) => b.l)) - 14, Math.min(...boxes.map((b) => b.t)) - 22, Math.max(...boxes.map((b) => b.r)) + 14, Math.max(...boxes.map((b) => b.d)) + 14];
  // Whole on a phone, where cutting the sides would cut words.
  const w = Math.min(width, Math.max(width < 500 ? width : WIDTH, r - l, ((d - t) * WIDTH) / HEIGHT));
  const h = Math.min(height, (w * HEIGHT) / WIDTH);
  const within = (v, most) => Math.max(0, Math.min(most, v));
  const x = within((l + r - w) / 2, width - w);
  // What's too tall shows from its top.
  const y = within(d - t > h ? t : (t + d - h) / 2, height - h);
  const png = await page.screenshot({ clip: { x, y, width: w, height: h } });
  await sharp(png).resize(PIXELS).webp({ quality: 72 }).toFile(`${out}${name}.webp`);
  const share = (v, of) => Math.round((v / of) * 1000) / 10;
  return {
    name,
    across: Math.round(w),
    marks: boxes.map((b) => {
      const [left, top] = [Math.max(b.l, x + 1), Math.max(b.t, y + 1)];
      return { n: b.n, x: share(left - x, w), y: share(top - y, h), w: share(Math.min(b.r, x + w - 1) - left, w), h: share(Math.min(b.d, y + h - 1) - top, h) };
    }),
  };
}

const sandbox = "/opt/pw-browsers/chromium";
const browser = await chromium.launch(existsSync(sandbox) ? { executablePath: sandbox } : {});
for (const f of readdirSync(out)) if (f.endsWith(".webp")) rmSync(out + f);
const all = {};
for (const device of ["phone", "wide"]) for (const theme of ["light", "dark"]) all[`${device}-${theme}`] = await pass(browser, device, theme);
await browser.close();

const imports = [];
const picture = (name) => {
  imports.push(`import ${name.replace(/-(\w)/g, (_, c) => c.toUpperCase())} from "./${name}.webp";`);
  return name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
};
const lines = LESSON_IDS.map((id) => {
  const shots = LESSONS[id].shots.map((_, n) => {
    const of = (device) => {
      const [light, dark] = ["light", "dark"].map((theme) => all[`${device}-${theme}`][id][n]);
      return `{ light: ${picture(light.name)}, dark: ${picture(dark.name)}, across: ${light.across}, marks: ${JSON.stringify(light.marks).replace(/"/g, "")} }`;
    };
    return `    { phone: ${of("phone")}, wide: ${of("wide")} },\n`;
  });
  return `  "${id}": [\n${shots.join("")}  ],\n`;
});
writeFileSync(
  `${out}index.ts`,
  `// Written by scripts/tour-shots.mjs. Take the pictures again rather than change it by hand.
import type { StaticImageData } from "next/image";
import type { LessonId } from "../lessons";
${imports.join("\n")}

/** Where a step's ring goes, in hundredths of the picture. */
export type Mark = { n: number; x: number; y: number; w: number; h: number };
/** Across: how wide it was on the screen. */
export type Picture = { light: StaticImageData; dark: StaticImageData; across: number; marks: Mark[] };

export const SHOTS: Record<LessonId, { phone: Picture; wide: Picture }[]> = {
${lines.join("")}};
`,
);
console.log(`${imports.length} pictures`);
