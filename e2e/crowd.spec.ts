import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import postgres from "postgres";
import { CROWD, foreignMarks, removeCrowd, seedCrowd } from "./crowd/people.mjs";
import { PASSWORD } from "./fixtures.mjs";

// Several people at the same moment, and one person in several places. Each has
// their own mark in everything they keep, so what belongs to someone else shows.
const DB = process.env.E2E_DATABASE_URL;
// In order, by one worker: they share the people.
test.describe.configure({ mode: "default" });
test.skip(!DB, "needs E2E_DATABASE_URL");
const sql = DB ? postgres(DB, { max: 1, idle_timeout: 5, connection: { search_path: "app,public" } }) : null!;
type Person = (typeof CROWD)[number];

const PHONE = { viewport: { width: 384, height: 700 }, hasTouch: true, isMobile: true, timezoneId: "UTC" };
const DESK = { viewport: { width: 1280, height: 800 }, timezoneId: "UTC" };

/** Everything that went wrong in a browser, and every answer that held someone else's mark. */
function watch(context: BrowserContext, person: () => Person) {
  const seen: string[] = [];
  const reading: Promise<unknown>[] = [];
  context.on("weberror", (e) => seen.push(`error for ${person().mark}: ${e.error().message}`));
  context.on("response", (res) => {
    if (!/json|html|x-component|text\/plain/.test(res.headers()["content-type"] ?? "")) return;
    const { mark } = person();
    const gone = () => "";
    reading.push(res.text().catch(gone).then((text) => foreignMarks(text, mark).forEach((m) => seen.push(`${mark} was sent ${m} by ${res.url()}`))));
  });
  return async () => {
    await Promise.all(reading);
    return seen;
  };
}

async function signIn(page: Page, { email }: Person) {
  if (!page.url().includes("/login")) await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
}
async function signOut(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("**/login**");
}
const shown = (page: Page) => page.locator("body").innerText();
const words = (page: Page) => page.locator(".cm-content");
const savedAs = async (id: string) => (await sql`select content from directory_items where id = ${id}`)[0].content as string;

test.beforeAll(() => seedCrowd(DB!));
test.afterAll(async () => {
  await sql.end();
  await removeCrowd(DB!);
});

test("six people use the app at once, on phones and computers, and each sees only their own", async ({ browser }) => {
  test.setTimeout(120_000);
  const all = await Promise.all(
    CROWD.slice(0, 6).map(async (person, i) => {
      const context = await browser.newContext(i % 2 ? PHONE : DESK);
      return { person, context, page: await context.newPage(), problems: watch(context, () => person) };
    }),
  );
  await Promise.all(all.map(({ page, person }) => signIn(page, person)));
  await Promise.all(
    all.map(async ({ page, person }, i) => {
      const places = [
        async () => {
          await page.goto("/money");
          await expect(page.getByText(`Account ${person.mark}`).first()).toBeVisible();
        },
        async () => {
          await page.goto("/body");
          await expect(page.getByText(`You slept well, ${person.mark}.`).first()).toBeVisible();
        },
        async () => {
          await page.goto(`/directory?item=${person.note}`);
          await expect(words(page)).toContainText(person.mark);
          await words(page).click();
          await page.keyboard.press("ControlOrMeta+End");
          await page.keyboard.type(` Typed by ${person.mark}.`);
          await expect.poll(() => savedAs(person.note)).toContain(`Typed by ${person.mark}.`);
        },
        async () => {
          await page.goto("/home/check-in");
          await page.getByRole("main").getByRole("button", { name: new RegExp(`Piano ${person.mark}`) }).first().click();
          await page.getByRole("button", { name: "30m", exact: true }).click();
          await page.getByRole("button", { name: "Confirm" }).click();
          await expect.poll(async () => (await sql`select minutes from skill_checkins where user_id = ${person.id} and confirmed`).map((r) => r.minutes)).toEqual([30]);
        },
        async () => {
          await page.goto("/ask");
          await page.getByRole("textbox", { name: "Your question" }).fill(`What do I keep about ${person.mark}?`);
          await page.keyboard.press("Enter");
          // The stand-in AI says whose things it was shown.
          await expect(page.getByText(`I was shown ${person.mark}.`).first()).toBeVisible({ timeout: 20_000 });
        },
        async () => {
          await page.goto("/study?tab=cards");
          await expect(page.getByRole("main")).toContainText(person.mark);
        },
      ];
      // Everyone goes round in another order.
      for (const visit of [...places.slice(i), ...places.slice(0, i)]) {
        await visit();
        await page.reload();
        expect(foreignMarks(await shown(page), person.mark)).toEqual([]);
      }
    }),
  );
  for (const { problems } of all) expect(await problems()).toEqual([]);
  await Promise.all(all.map(({ context }) => context.close()));
});

/** Everything this browser keeps: storage, whole pages for offline, and the sidebar's copy. */
const keptHere = (page: Page) =>
  page.evaluate(async () => {
    const kept = Object.entries({ ...localStorage }).map(([k, v]) => `localStorage ${k}: ${v}`);
    kept.push(...Object.entries({ ...sessionStorage }).map(([k, v]) => `sessionStorage ${k}: ${v}`));
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) kept.push(`${name} ${req.url}: ${await (await cache.match(req))!.text()}`);
    }
    for (const { name } of await indexedDB.databases()) {
      const open = await new Promise<IDBDatabase>((done) => Object.assign(indexedDB.open(name!), { onsuccess(this: IDBOpenDBRequest) { done(this.result); } }));
      for (const store of open.objectStoreNames) {
        const rows = await new Promise((done) => Object.assign(open.transaction(store).objectStore(store).getAll(), { onsuccess(this: IDBRequest) { done(this.result); } }));
        kept.push(`indexedDB ${store}: ${JSON.stringify(rows)}`);
      }
      open.close();
    }
    return kept;
  });

const twoOn = async (browser: Browser) => {
  const context = await browser.newContext(DESK);
  const who = { now: CROWD[6] };
  return { context, who, problems: watch(context, () => who.now) };
};

test("the next person on a shared computer finds nothing of the last one", async ({ browser }) => {
  const [ada, bob] = [CROWD[6], CROWD[7]];
  const { context, who, problems } = await twoOn(browser);
  const page = await context.newPage();
  await signIn(page, ada);
  for (const path of [`/directory?item=${ada.note}`, `/feeds?article=${ada.article}`, "/today", "/study?tab=cards"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toContainText(ada.mark);
  }
  // A review that couldn't be sent, as a lost connection leaves one.
  await page.evaluate((id) => {
    const scope = localStorage.getItem("app.activeUser.v1");
    const grades = JSON.stringify([{ id, quality: 4, reviewId: crypto.randomUUID(), at: new Date().toISOString() }]);
    for (const key of ["review.pendingGrades.v1", `review.pendingGrades.v1.u_${scope}`]) localStorage.setItem(key, grades);
  }, ada.card);
  // What isn't under anyone's name is the browser's own, and says nothing of her.
  const unnamed = await page.evaluate(() => Object.keys(localStorage).filter((key) => !key.includes(".u_")));
  await signOut(page);
  who.now = bob;
  await signIn(page, bob);
  // Ada's folders, as an answer that came after she left would have put them back.
  await page.goto("/home");
  await page.evaluate(async ([user, name]) => {
    const db = await new Promise<IDBDatabase>((done) => Object.assign(indexedDB.open("second-brain"), { onsuccess(this: IDBOpenDBRequest) { done(this.result); } }));
    const write = db.transaction(["folders", "meta"], "readwrite");
    write.objectStore("folders").put({ id: "left", name, parentId: null, position: 0, isInbox: false });
    write.objectStore("meta").put({ key: "sidebar", userId: user, syncedAt: Date.now() });
    await new Promise((done) => (write.oncomplete = done));
    db.close();
  }, [ada.id, `Folder left by ${ada.mark}`]);
  await page.route("**/api/sidebar", (route) => route.abort());
  const folders = async () => {
    await page.goto("/directory");
    await page.getByTitle("Export knowledge base").click();
    await page.getByRole("dialog").getByRole("button", { name: "folder" }).click();
    await page.waitForTimeout(1000);
    return page.getByRole("dialog").innerText();
  };
  expect.soft(foreignMarks(await folders(), bob.mark)).toEqual([]);
  // His own take their place once they can be had.
  await page.unroute("**/api/sidebar");
  await folders();
  for (const path of ["/directory", "/feeds", "/today", "/study?tab=review", "/home"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    // Long enough for the page to send whatever it finds waiting.
    if (path.includes("review")) await page.waitForTimeout(1500);
    expect(foreignMarks(await shown(page), bob.mark)).toEqual([]);
  }
  expect(await problems()).toEqual([]);

  // What is Ada's own stays hers: under her name, where Bob's pages don't look.
  const open = (await keptHere(page)).filter((line) => foreignMarks(line, bob.mark).length && !/^localStorage \S+\.u_/.test(line));
  expect(open.map((line) => line.slice(0, 120))).toEqual([]);
  // (The width of its panes is the same for everybody.)
  expect.soft(unnamed.filter((key) => !key.startsWith("react-resizable-panels:") && !["theme", "app.activeUser.v1", "app.prefsClaimed.v1", "app.icon.v1"].includes(key) && key !== "review.pendingGrades.v1")).toEqual([]);

  // And her review is still there for her.
  await signOut(page);
  who.now = ada;
  await signIn(page, ada);
  await page.goto("/study?tab=review");
  await expect.poll(async () => (await sql`select repetitions from directory_flashcards where id = ${ada.card}`)[0].repetitions).toBe(1);
  await context.close();
});

test("a tab left open doesn't act for whoever signed in since", async ({ browser }) => {
  const [ada, bob] = [CROWD[8], CROWD[9]];
  const { context } = await twoOn(browser);
  const [left, other] = [await context.newPage(), await context.newPage()];
  await signIn(left, ada);
  await left.goto("/money");
  await expect(left.getByText(`Account ${ada.mark}`).first()).toBeVisible();
  await other.goto("/home");
  await signOut(other);
  await signIn(other, bob);
  // It leaves Ada's figures by itself.
  await expect(left.getByText(`Account ${ada.mark}`)).toHaveCount(0);
  expect(foreignMarks(await shown(left), bob.mark)).toEqual([]);
  await context.close();
});

test("a note open in two places keeps what was written in both", async ({ browser }) => {
  const person = CROWD[10];
  const [desk, phone] = [await browser.newContext(DESK), await browser.newContext(PHONE)];
  const [one, two] = [await desk.newPage(), await phone.newPage()];
  await Promise.all([signIn(one, person), signIn(two, person)]);
  for (const page of [one, two]) {
    await page.goto(`/directory?item=${person.note}`);
    await expect(words(page)).toContainText("The start of");
  }
  const type = async (page: Page, text: string) => {
    await words(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(text);
  };
  await type(one, " From the computer.");
  await expect.poll(() => savedAs(person.note)).toContain("From the computer.");
  await type(two, " From the phone.");
  // The phone hadn't seen the other line, so it asks instead of writing over it.
  await two.waitForTimeout(2000);
  expect(await savedAs(person.note)).toContain("From the computer.");
  await expect(two.getByText("This note was changed somewhere else")).toBeVisible();
  expect(await savedAs(person.note)).not.toContain("From the phone.");
  await two.getByRole("button", { name: "Keep both" }).click();
  await expect.poll(() => savedAs(person.note)).toContain("From the phone.");
  expect(await savedAs(person.note)).toContain("From the computer.");
  // And goes on as usual.
  await type(two, " And more.");
  await expect.poll(() => savedAs(person.note)).toContain("And more.");
  await Promise.all([desk.close(), phone.close()]);
});

test("two devices can change different settings at the same moment", async ({ browser }) => {
  const person = CROWD[11];
  const contexts = await Promise.all([DESK, DESK].map((o) => browser.newContext(o)));
  const [one, two] = await Promise.all(contexts.map((c) => c.newPage()));
  await Promise.all([signIn(one, person), signIn(two, person)]);
  await Promise.all([one, two].map((page) => page.goto("/settings?section=appearance")));
  await one.getByRole("radio", { name: "Dark" }).first().click();
  const saved = async () => (await sql`select settings->'preferences'->'preferences' as p from user_settings where user_id = ${person.id}`)[0].p;
  await expect.poll(async () => (await saved())?.appearance.mode).toBe("dark");
  // The second device still shows the old one when it changes something else.
  await two.getByRole("button", { name: "Ocean" }).click();
  await expect.poll(async () => (await saved())?.appearance.palette).toBe("ocean");
  expect((await saved()).appearance.mode).toBe("dark");
  await Promise.all(contexts.map((c) => c.close()));
});
