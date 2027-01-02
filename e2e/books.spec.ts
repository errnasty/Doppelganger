import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, READER } from "./fixtures.mjs";

// From an empty library to a light novel being read and a web novel finished. In
// order: each step needs the last. Open Library is mock-library.mjs.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");
test.use({ timezoneId: "UTC" });

let page: Page;
const errors: string[] = [];
const main = () => page.locator("#content");
const number = async (label: string, value: number) => {
  const field = page.getByLabel(label);
  await field.fill(String(value));
  await field.blur();
};
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ timezoneId: "UTC" });
  page.on("pageerror", (e) => errors.push(String(e.stack)));
  await page.goto("/login");
  await page.getByLabel("Email").fill(READER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home$/);
});
test.afterAll(() => page.close());

/** The cover really arrived, rather than the plain one standing in. */
const shown = (within = main()) => expect.poll(() => within.locator("img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);

test("a light novel is found online and added with its cover", async () => {
  await page.goto("/books");
  await expect(page.getByRole("heading", { level: 1, name: "Books" })).toBeVisible();
  await page.getByRole("link", { name: "Add a book" }).first().click();
  await page.waitForURL("**/books/new");
  await page.getByLabel("Title, author or ISBN").fill("shadow");
  await page.keyboard.press("Enter");
  await expect(page.getByText("2 found on Open Library")).toBeVisible();
  const novel = page.getByRole("button", { name: /Shadow Slave, Book 1: Child of Shadows/ });
  await shown(novel);
  await novel.click();
  await expect(page.getByLabel("Title")).toHaveValue("Shadow Slave, Book 1: Child of Shadows");
  await number("Last page read", 40);
  await page.getByRole("button", { name: "Add book" }).click();
  await page.waitForURL(/\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Page 40 of 592")).toBeVisible();
  await shown();
});

test("reading it moves the place, counts as reading, and can be taken back", async () => {
  await number("Page reached", 100);
  await number("Time spent", 90);
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("Page 100 of 592")).toBeVisible();
  await expect(page.getByText("60 pages · 90 min")).toBeVisible();
  await page.goto("/study");
  const knowledge = main().getByRole("listitem");
  await expect(knowledge.filter({ hasText: "Days a week with reading or cards" }).first()).toBeVisible();
  await expect(knowledge.filter({ hasText: "Books finished in 12 months" })).toContainText("0");
  await page.goBack();
  await page.getByRole("button", { name: /^Remove the reading of/ }).click();
  await expect(page.getByText("Page 40 of 592")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reading days" })).toHaveCount(0);
});

test("a web novel is added by hand, in chapters, and the wall filters", async () => {
  await page.goto("/books/new");
  await page.getByLabel("Title, author or ISBN").fill("Lord of the Mysteries");
  await main().getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("Nothing found on Open Library")).toBeVisible();
  await page.getByRole("button", { name: "Add one by hand" }).click();
  await page.getByRole("radio", { name: /^Chapters/ }).check();
  await page.getByRole("radio", { name: "Finished" }).check();
  await number("Chapters so far", 1432);
  await page.getByRole("button", { name: "Add book" }).click();
  await page.waitForURL(/\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Chapter 1,432 of 1,432")).toBeVisible();

  await page.goto("/books");
  await expect(main().getByRole("listitem")).toHaveCount(2);
  await page.getByRole("radio", { name: "Finished" }).click();
  await expect(main().getByRole("listitem")).toHaveText(/Lord of the Mysteries/);
  await page.goto("/study");
  await expect(main().getByRole("listitem").filter({ hasText: "Books finished in 12 months" })).toContainText("1");
});

test("a cover can be given by hand, and a book removed", async () => {
  await page.goto("/books");
  await page.getByRole("link", { name: "Lord of the Mysteries" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForURL("**/edit");
  const picture = Buffer.from(await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 90 });
    canvas.getContext("2d")!.fillRect(0, 0, 60, 90);
    return canvas.toDataURL("image/png").split(",")[1];
  }), "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: picture });
  await expect(page.getByRole("button", { name: "Change cover" })).toBeVisible();
  await shown();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Remove" }).click();
  await page.waitForURL(/\/books$/);
  await expect(main().getByRole("listitem")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a cover that can't be had leaves the book's name in its place", async () => {
  await page.route("**/api/books/*/cover*", (route) => route.fulfill({ status: 404 }));
  await page.reload();
  await expect(main().getByRole("listitem").locator("[aria-hidden]").getByText("Shadow Slave, Book 1: Child of Shadows")).toBeVisible();
  await expect(main().locator("img")).toHaveCount(0);
  await page.unroute("**/api/books/*/cover*");
  await page.reload();
  await shown();
});

test("covers are only for who they belong to", async ({ request }) => {
  const src = (await main().locator("img").first().getAttribute("src"))!;
  expect((await page.request.get(src)).status()).toBe(200);
  expect((await request.get(src, { maxRedirects: 0 })).status()).toBe(401);
  expect((await request.get("/api/books/found/101", { maxRedirects: 0 })).status()).toBe(401);
});

test("a web novel found as a volume keeps its cover when it's counted in chapters", async () => {
  await page.goto("/books");
  await page.getByRole("link", { name: "Shadow Slave, Book 1: Child of Shadows" }).first().click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForURL("**/edit");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Remove" }).click();
  await page.waitForURL(/\/books$/);
  await page.goto("/books/new");
  await page.getByLabel("Title, author or ISBN").fill("shadow");
  await main().getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: /Shadow Slave, Book 1/ }).click();
  await page.getByLabel("Title").fill("Shadow Slave");
  await page.getByRole("radio", { name: /^Chapters/ }).check();
  await number("Chapters so far", 3289);
  await number("Last chapter read", 2188);
  await page.getByRole("button", { name: "Add book" }).click();
  await page.waitForURL(/\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Chapter 2,188 of 3,289")).toBeVisible();
  await shown();
  // New chapters come out, and reading past the last known one moves it along.
  await number("Chapter reached", 3300);
  await number("Time spent", 30);
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("Chapter 3,300 of 3,300")).toBeVisible();
});
