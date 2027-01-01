import { mkdirSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";
import postgres from "postgres";
import { ANSWER, ARTICLE, CARD, MONEY_USER, NOTE, PASSWORD, STRANGER, USER, MOCK_PORT } from "./fixtures.mjs";

/**
 * The signed-in app against a real Postgres, with sign-in and the AI answered
 * by mock-backend.mjs. Needs E2E_DATABASE_URL (a local pgvector database).
 */
const DB = process.env.E2E_DATABASE_URL;

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
}

// Signs in once per worker and reuses the cookies.
const test = base.extend<object, { session: string }>({
  session: [
    async ({ browser }, provide, info) => {
      const page = await browser.newPage({ baseURL: info.project.use.baseURL });
      await signIn(page);
      mkdirSync("test-results", { recursive: true });
      const path = `test-results/session-${info.workerIndex}.json`;
      await page.context().storageState({ path });
      await page.close();
      await provide(path);
    },
    { scope: "worker" },
  ],
  storageState: ({ session }, provide) => provide(session),
});

// One after another: they share an account, and some change what the others see, such as its AI model.
test.describe.configure({ mode: "default" });

/** Narrower than where a row opens beside its list (touches.spec.ts has that). */
const ONE_PAGE = { width: 1100, height: 800 };

test.skip(!DB, "set E2E_DATABASE_URL to run the signed-in tests");

// Not closed after the tests: a worker can come back to this file, so ending it
// would break the next one. Idle connections close themselves.
const sql = DB
  ? postgres(DB, { max: 2, idle_timeout: 5, connection: { search_path: "app,public" } })
  : null!;

/** Page errors and console errors, minus failed loads of outside images. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) {
      errors.push(m.text());
    }
  });
  return errors;
}

base.describe("sign-in", () => {
  base.skip(!DB, "set E2E_DATABASE_URL to run the signed-in tests");

  base("opens Home, and signing out closes the app again", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL("**/login**");
    await page.goto("/today");
    await page.waitForURL("**/login**");
  });

  base("refuses a wrong password", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(USER.email);
    await page.getByLabel("Password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match.")).toBeVisible();
  });

  const signUp = async (page: Page, email: string) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Confirm password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
  };

  base("someone let in goes from signing up to Home", async ({ page }) => {
    await signUp(page, USER.email);
    await page.waitForURL(/\/home/);
  });

  base("someone not let in yet is told so, and the owner can let them in from Settings", async ({ page, browser }) => {
    const told = page.getByText("hasn't let you in yet");
    await sql`delete from app.people`;
    await signUp(page, STRANGER.email);
    await expect(told).toBeVisible();
    for (const path of ["/", "/today"]) {
      await page.goto(path);
      await expect(told).toBeVisible();
    }
    // From the front page, as a person would.
    await page.context().clearCookies();
    await page.goto("/");
    await page.getByRole("link", { name: "Sign in" }).first().click();
    await page.getByLabel("Email").fill(STRANGER.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(told).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();

    const owner = await browser.newPage();
    await signIn(owner);
    // Home says that someone is waiting, and leads to where they are let in.
    await owner.getByRole("main").getByRole("link", { name: /asking to join/ }).click();
    await owner.waitForURL(/setting=people/);
    await owner.getByRole("button", { name: `Let ${STRANGER.email} in` }).click();
    await expect(owner.getByText(`${STRANGER.email} can use the app now`)).toBeVisible();
    const row = owner.getByRole("list", { name: "People who can use the app" }).getByRole("listitem").filter({ hasText: STRANGER.email });
    await expect(row).toContainText(/Hasn't signed in yet|Using the app/);

    // In at once, without the owner's own settings to change.
    await page.goto("/home");
    await page.waitForURL("**/welcome");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/settings?section=account");
    await expect(page.getByRole("heading", { name: "Password", exact: true }).or(page.getByText("Change password")).first()).toBeVisible();
    await expect(page.getByText("People who can use the app")).toHaveCount(0);

    // And out again at once.
    await row.getByRole("button", { name: `Remove ${STRANGER.email}` }).click();
    await expect(row).toHaveCount(0);
    await page.goto("/home");
    await expect(told).toBeVisible();

    const box = owner.getByLabel("Their email address");
    await box.fill("not an address");
    await box.press("Enter");
    await expect(owner.getByText("doesn't look like an email address")).toBeVisible();
    await box.fill("Someone@Example.com");
    await box.press("Enter");
    await expect(owner.getByText("someone@example.com", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Remove someone@example.com" }).click();
    await owner.close();
  });
});

test("every tab and screen opens without errors", async ({ page }) => {
  const errors = watchErrors(page);
  for (const path of ["/home", "/home/check-in", "/home/week", "/home/skills/new", "/body", "/body/plan", "/body/plan/goals", "/body/plan/chats", "/body/gym", "/body/activities", "/body/activities/1", "/body/activities/2", "/body/activities/4", "/body/activities/upload", "/body/trends", "/body/stats/strength", "/body/stats/stamina", "/today", "/feeds", "/feeds?view=all&sort=trending", "/directory", "/documents", "/tags", "/ask", "/study", "/money", "/money/accounts/new", "/money/transactions", "/money/transactions?review=1", "/money/rules", "/money/alerts", "/money/budgets", "/money/savings", "/money/investments", "/money/investments/ibkr", "/settings", "/settings/problems", "/settings/admin"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("main"), path).not.toBeEmpty();
  }
  expect(errors).toEqual([]);
});

test("Today writes the brief and shows the cards due", async ({ page }) => {
  await page.goto("/today");
  await expect(page.locator("main strong", { hasText: "line up" }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("main").getByText(/^\d cards? due$/).first()).toBeVisible();
});

test("when the chosen model refuses, Claude writes the brief and answers in Ask, and says why", async ({ page }) => {
  const sql = postgres(DB!, { max: 1 });
  const choose = (model: string | null) =>
    sql`update app.user_settings set settings = settings || ${sql.json({ aiModel: model })} where user_id = ${USER.id}`;
  try {
    await choose("anthropic/claude-sonnet-4.6");
    await page.goto("/today");
    await page.getByRole("button", { name: "Brief options" }).click();
    await page.getByRole("menuitem", { name: "Write it again" }).click();
    await expect(
      page.getByText(/Sonnet 4\.6 \(OpenRouter\) didn't answer, so Claude did\. The AI service is out of credit\. Reference \w+\./),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("main strong", { hasText: "line up" }).first()).toBeVisible();

    await page.goto("/ask");
    // This account runs the app, so it may choose.
    await expect(page.getByRole("button", { name: "Model: Sonnet 4.6 (OpenRouter)" })).toBeVisible();
    await page.getByRole("textbox", { name: "Your question" }).fill("Why do tides come twice a day?");
    await page.keyboard.press("Enter");
    const note = page.getByText(/Sonnet 4\.6 \(OpenRouter\) didn't answer, so Claude did\. The AI service is out of credit\. Reference \w+\./);
    await expect(note).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("main strong", { hasText: "line up" }).first()).toBeVisible();
    // Kept with the chat.
    await page.waitForURL(/thread=/);
    await expect(async () => {
      await page.reload();
      await expect(note).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15_000 });
  } finally {
    await choose(null);
    await sql.end();
  }
});

test("Body says what was trained, in words beside the figure", async ({ page }) => {
  await page.goto("/body");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Muscles trained" })).toBeVisible();
  const part = (name: string) => main.getByRole("listitem").filter({ hasText: new RegExp(`^${name}`) });
  await expect(part("Legs")).toHaveText("Legs9");
  await expect(part("Arms")).toContainText("none");
  await expect(main.getByText("2 more sets aren’t counted")).toBeVisible();
  // The whole row opens the stat, calibrated or not.
  await expect(main.getByRole("link", { name: "Strength", exact: true })).toBeVisible();
  await main.getByRole("link", { name: "Stamina", exact: true }).click();
  await page.waitForURL(/\/body\/stats\/stamina$/);
});

test("Activities lists every kind, filters by type and pages back", async ({ page }) => {
  await page.goto("/body");
  await page.getByRole("link", { name: "All activities" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Activities" })).toBeVisible();
  const rows = page.locator("main li");
  await expect(rows).toHaveCount(50);
  await page.getByRole("link", { name: "Older activities" }).click();
  await expect(rows).toHaveCount(10);
  await page.getByRole("combobox", { name: "Type of activity" }).click();
  await page.getByRole("option", { name: "Ultimate disc (15)" }).click();
  await expect(rows).toHaveCount(15);
  await expect(page.getByText("Morning run")).toHaveCount(0);
});

test("notes render as Markdown", async ({ page }) => {
  await page.goto(`/directory?item=${NOTE.id}`);
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("heading", { name: "Spring tides" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "sun and moon" })).toBeVisible();
});

test("Ask streams an answer and renders it", async ({ page }) => {
  await page.goto("/ask");
  await page.getByRole("textbox", { name: "Your question" }).fill("What causes spring tides?");
  await page.keyboard.press("Enter");
  const bold = ANSWER.match(/\*\*(.+?)\*\*/)![1];
  await expect(page.locator("strong", { hasText: bold })).toBeVisible({ timeout: 20_000 });
  // The answer cites [1], so that is its one source.
  await expect(page.getByText("Sources", { exact: true })).toBeVisible();

  // What they thought of it is kept with it, and can be taken back.
  await page.waitForURL(/thread=/);
  const no = page.getByRole("button", { name: "Not helpful" });
  await no.click();
  await page.getByRole("group", { name: "What was wrong?" }).getByRole("button", { name: "Wrong source" }).click();
  await expect(page.getByText("Thanks, that’s noted")).toBeVisible();
  await page.reload();
  await expect(no).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "What was wrong?" })).toHaveCount(0);
  await no.click();
  await expect(no).toHaveAttribute("aria-pressed", "false");

  // Its number opens the lines it went by, without leaving the answer.
  const source = page.getByRole("button", { name: NOTE.title }).last();
  await expect(source).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "[1]" }).click();
  await expect(source).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("mark")).toContainText("sun and moon");
  // And from there to the same lines in the note, marked.
  await page.getByRole("button", { name: "Open the note here" }).click();
  await page.waitForURL(new RegExp(`/directory\\?item=${NOTE.id}`));
  await expect(page.locator(".prose-note strong", { hasText: "sun and moon" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...(CSS.highlights.get("sought-lines") ?? [])].join(""))).toContain("sun and moon");
});

test("Ask picks a tool by itself, and saves nothing until its card is tapped", async ({ page }) => {
  const tasks = () => sql`select content from app.directory_items where user_id = ${USER.id} and title = 'Tasks'`;
  await sql`delete from app.directory_items where user_id = ${USER.id} and title = 'Tasks'`;
  await page.goto("/ask");
  await expect(page.getByRole("button", { name: "Tools" })).toHaveCount(0);
  await page.getByRole("button", { name: "Add a task to stretch tonight" }).click();
  const card = page.getByRole("group", { name: "Add task: Stretch for ten minutes" });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("It's ready to tap.")).toBeVisible();
  expect(await tasks()).toHaveLength(0);

  await card.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Task added: Stretch for ten minutes")).toBeVisible();
  expect((await tasks())[0].content).toBe("- [ ] Stretch for ten minutes");
  // Still so when the chat is opened again.
  await page.waitForURL(/thread=/);
  await page.reload();
  await expect(page.getByText("Task added: Stretch for ten minutes")).toBeVisible();
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await page.waitForURL(/\/directory\?item=/);
  await expect(page.getByText("Stretch for ten minutes").first()).toBeVisible();
});

test("each answer says what it cost, and Settings adds it up", async ({ page, browser }) => {
  await page.goto("/ask");
  await page.getByRole("textbox", { name: "Your question" }).fill("What causes spring tides?");
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: /^Cost 0\.\d+ US cents$/ }).click({ timeout: 20_000 });
  await page.waitForURL(/\/settings/);
  const main = page.getByRole("main");
  await expect(main.getByText("US$4.50", { exact: true })).toBeVisible();
  await expect(main.getByText(/^Lasts .+ at about .+ a day$/)).toBeVisible();
  await expect(main.getByText(/^A question costs about 0\.\d+ US cents/)).toBeVisible();
  await expect(main.getByRole("figure", { name: "AI cost each day" })).toBeVisible();
  // Someone else's use is paid for by the owner, and none of their business.
  const context = await browser.newContext({ storageState: undefined });
  try {
    const other = await context.newPage();
    await other.goto("/login");
    await other.getByLabel("Email").fill(MONEY_USER.email);
    await other.getByLabel("Password").fill(PASSWORD);
    await other.getByRole("button", { name: "Sign in" }).click();
    await other.waitForURL(/\/(home|welcome)/);
    await other.goto("/settings?section=assistant");
    await expect(other.getByRole("heading", { name: "What Ask remembers" })).toBeVisible();
    await expect(other.getByText("AI cost")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Ask changes the app and the race goal, once each is tapped", async ({ page }) => {
  await page.goto("/ask");
  const ask = async (question: string) => {
    await page.getByRole("textbox", { name: "Your question" }).fill(question);
    await page.keyboard.press("Enter");
  };
  await ask("Use dark mode");
  const look = page.getByRole("group", { name: "Change it: Light or dark: Dark" });
  await expect(look).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await look.getByRole("button", { name: "Change it" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByText("Changed: Light or dark: Dark")).toBeVisible();

  await ask("Set my race date to 14 February");
  const race = page.getByRole("group", { name: /^Set race goal: Half marathon in 1:50:00/ });
  await race.getByRole("button", { name: "Set race goal" }).click({ timeout: 20_000 });
  await expect(page.getByText(/^Race goal saved: Half marathon/)).toBeVisible();
  await page.getByRole("link", { name: "Open", exact: true }).last().click();
  await page.waitForURL(/\/body$/);
  await expect(page.getByRole("heading", { name: "Race plan" })).toBeVisible();
  await expect(page.getByText(/Half marathon in 1:50:00/).first()).toBeVisible();

  // As the other tests expect to find it.
  await sql`update app.user_settings set settings = settings - 'preferences' where user_id = ${USER.id}`;
});

test("Ask draws the person's own figures, and what it remembers can be changed", async ({ page }) => {
  await sql`delete from app.ask_memory where user_id = ${USER.id}`;
  await page.goto("/ask");
  const ask = async (question: string) => {
    await page.getByRole("textbox", { name: "Your question" }).fill(question);
    await page.keyboard.press("Enter");
  };
  await ask("How has my sleep gone?");
  const chart = page.getByRole("region", { name: "Sleep, last 3 months" });
  await expect(chart).toBeVisible({ timeout: 20_000 });
  await expect(chart.getByRole("link", { name: "Open Body" })).toBeVisible();
  // The view follows an answer that a chart made longer, and the question after it.
  const end = page.getByRole("button", { name: "Make flashcard" }).last();
  await expect(end).toBeInViewport();

  await ask("Remember that I train in the morning");
  await expect(page.getByText("Remember that I train in the morning")).toBeInViewport();
  const card = page.getByRole("group", { name: "Remember: Trains in the morning." });
  await card.getByRole("button", { name: "Remember" }).click({ timeout: 20_000 });
  await expect(page.getByText("Remembered: Trains in the morning.")).toBeVisible();

  await page.getByRole("link", { name: "What Ask remembers about you" }).click();
  const facts = page.getByRole("list", { name: "What Ask remembers" });
  await facts.getByRole("button", { name: "Change: Trains in the morning." }).click();
  await facts.getByRole("textbox").fill("Trains before breakfast.");
  await facts.getByRole("button", { name: "Save" }).click();
  await expect(facts.getByText("Trains before breakfast.")).toBeVisible();
  await facts.getByRole("button", { name: "Forget: Trains before breakfast." }).click();
  await expect(facts).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(facts.getByText("Trains before breakfast.")).toBeVisible();
  await expect.poll(async () => (await sql`select fact from app.ask_memory where user_id = ${USER.id}`).map((f) => f.fact)).toEqual(["Trains before breakfast."]);
  await sql`delete from app.ask_memory where user_id = ${USER.id}`;
});

test("Ask answers about the person, and sends only what the question needs", async ({ page }) => {
  let asked = "";
  const sent = async () =>
    (await (await page.request.get(`http://localhost:${MOCK_PORT}/last-prompt`, { params: { asked } })).json()).prompt as string;
  const ask = async (question: string) => {
    asked = question;
    const before = await page.getByText("Sources", { exact: true }).or(page.getByText("From your data")).count();
    await page.getByRole("textbox", { name: "Your question" }).fill(question);
    await page.keyboard.press("Enter");
    await expect.poll(sent, { timeout: 20_000 }).toContain(question);
    await expect(page.getByText("Sources", { exact: true }).or(page.getByText("From your data"))).not.toHaveCount(before, { timeout: 20_000 });
  };
  const area = (name: string) => page.getByRole("button", { name, exact: true });

  await page.goto("/ask");
  await ask("How far did I run last month?");
  expect(await sent()).toContain("November 2026: 5 runs, 31 km");
  expect(await sent()).not.toContain('name=\\"Money totals');
  await expect(area("Body")).toBeVisible();
  await expect(area("Money totals")).toHaveCount(0);
  // Nothing in the library has to do with it, so none of it is sent or shown.
  expect(await sent()).not.toContain("<document id");
  expect(await sent()).not.toContain("DIRECTORY MAP:");
  await expect(page.getByText("Sources", { exact: true })).toHaveCount(0);

  // The areas are kept with the chat.
  await page.waitForURL(/thread=/);
  await expect(async () => {
    await page.reload();
    await expect(area("Body")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });

  await ask("Did I spend more than usual this month?");
  expect(await sent()).toContain('name=\\"Money totals');
  await expect(area("Money totals")).toBeVisible();

  await area("Body").first().click();
  await page.waitForURL("**/body");
});

test("Ask says when a message wasn't kept, and when the person is signed out", async ({ page }) => {
  await page.goto("/ask");
  const ask = async (question: string) => {
    await page.getByRole("textbox", { name: "Your question" }).fill(question);
    await page.keyboard.press("Enter");
  };
  const bold = page.locator("strong", { hasText: ANSWER.match(/\*\*(.+?)\*\*/)![1] });
  await ask("What causes spring tides?");
  await page.waitForURL(/thread=/);
  await expect(bold).toHaveCount(1, { timeout: 20_000 });
  const kept = () => sql`select 1 from app.ask_messages m join app.ask_threads t on t.id = m.thread_id where t.id = ${new URL(page.url()).searchParams.get("thread")}`;
  await expect.poll(async () => (await kept()).length).toBe(2);

  // Saving stops working while answers still come.
  const saves = (url: URL) => url.pathname === "/ask";
  await page.route(saves, (route) => (route.request().headers()["next-action"] ? route.abort() : route.continue()));
  await ask("And neap tides?");
  await expect(bold).toHaveCount(2, { timeout: 20_000 });
  await expect(page.getByText("Part of this conversation wasn't saved")).toBeVisible({ timeout: 15_000 });
  expect((await kept()).length).toBe(2);
  await page.unroute(saves);

  await page.context().clearCookies();
  await ask("Which is bigger?");
  await expect(page.getByText("You're signed out. Reload the page to sign in again.").first()).toBeVisible({ timeout: 15_000 });
});

test("Study goes by the person's own day, not the server's", async ({ page, browser }) => {
  // Somewhere it is always a different date from the server's.
  const timezoneId = new Date().getUTCHours() >= 10 ? "Pacific/Kiritimati" : "Etc/GMT+12";
  const [before] = await sql`select timezone from app.profiles where id = ${USER.id}`;
  const context = await browser.newContext({ timezoneId, storageState: await page.context().storageState() });
  try {
    const away = await context.newPage();
    const errors = watchErrors(away);
    // Leaving a page cuts off whatever it was still saving, which isn't what this is about.
    const mismatches = () => errors.filter((e) => !/Failed to fetch/.test(e));
    const day = new Intl.DateTimeFormat("en-GB", { timeZone: timezoneId, weekday: "long", day: "numeric", month: "long" });
    await away.goto("/study?tab=tasks");
    await expect(away.getByRole("heading", { name: "Tasks" })).toBeVisible();
    await away.goto("/study?tab=calendar");
    const [weekday, ...rest] = day.format(new Date()).replace(",", "").split(" ");
    await expect(away.locator("main")).toContainText(new RegExp(`${weekday},? ${rest.join(" ")}`));
    await away.getByTitle("Next month").click();
    await expect(away.getByTitle("Previous month")).toBeVisible();
    expect(mismatches()).toEqual([]);
  } finally {
    await context.close();
    // Opening the app there also saved that timezone.
    await sql`update app.profiles set timezone = ${before.timezone} where id = ${USER.id}`;
  }
});

test("search shows a note as it reads, and a focused row keeps its outline", async ({ page }) => {
  await page.goto("/search?q=moon");
  await expect(page.locator("main")).toContainText(/sun and moon/);
  await expect(page.locator("main")).not.toContainText("**");
  await page.goto("/body");
  const row = page.locator('main li a[href^="/body/activities/"]').first();
  await row.focus();
  // The card around the rows clips whatever is drawn outside them.
  expect(await row.evaluate((e) => parseFloat(getComputedStyle(e).outlineOffset))).toBeLessThan(0);
});

test("a flashcard review is saved with the time it took", async ({ page }) => {
  await page.goto("/study?tab=review");
  await expect(page.getByText(CARD.question)).toBeVisible();
  await page.getByRole("button", { name: /Show answer/ }).click();
  await expect(page.getByText(CARD.answer)).toBeVisible();
  // The clock starts once the page works, which the answer showing proves.
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Good/ }).click();
  await expect
    .poll(async () => {
      const [r] = await sql`select rating, duration_seconds as s from flashcard_reviews
                            where card_id = ${CARD.id}`;
      return r && r.rating === 3 && r.s >= 1;
    }, { timeout: 15_000 })
    .toBe(true);
  const [card] = await sql`select due_date > now() as later from directory_flashcards where id = ${CARD.id}`;
  expect(card.later).toBe(true);
});

test("a session from the watch is corrected and saved", async ({ page }) => {
  await page.setViewportSize(ONE_PAGE);
  await page.goto("/body/gym/new");
  await expect(page.getByText("Filled in from your watch")).toBeVisible();
  const weight = page.getByLabel("Set 2 weight");
  await expect(weight).toHaveValue(/50/);
  await weight.fill("55");
  await page.getByRole("button", { name: "Save workout" }).click();
  await page.waitForURL("**/body/gym");
  await page.getByText("2 × 5 · 50–55 kg").click();
  // The session in full, against the last time the same exercise was done.
  await expect(page.getByRole("heading", { name: "Strength", level: 1 })).toBeVisible();
  await expect(page.getByText("55 kg × 5", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Best set .* from 60 kg × 5 on /)).toBeVisible();
});

test("the plan changes when asked, only once it's accepted, and goes to Garmin with the same tap", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/body/plan");
  await page.waitForLoadState("networkidle");
  const week = page.getByRole("region", { name: "This week" }).or(page.getByRole("region", { name: "Next week" }));
  // Today is done, so it opens at the next one, which late in a week is in the next.
  if (await page.getByRole("region", { name: "Next week" }).count()) await page.getByRole("button", { name: "This week" }).click();
  await expect(week.getByRole("button", { name: /Easy run, done$/ })).toBeVisible();
  await page.getByLabel("Change the plan").fill("Push and legs tomorrow, in 1h 15m");
  await page.getByLabel("Change the plan").press("Enter");
  const offer = page.getByRole("group", { name: "Suggested changes" });
  await expect(offer).toContainText("Tomorrow: Push and legs");
  // The stand-in AI asks for 90 kg and two hours. A step up from 62.5 kg is all it gets, and a tenth more than 45 minutes.
  await expect(offer).toContainText("2 × 5 · 65 kg");
  await expect(offer).toContainText("3 min rest");
  await expect(offer).toContainText("49m");
  await expect(page.getByRole("list", { name: "Safety limits" })).toContainText("Run kept to 49 min");
  // Garmin's calendar has a race within the week.
  await expect(page.getByRole("list", { name: "Safety limits" })).toContainText("Fewer sets in the last week before your Club 10K");
  await offer.getByRole("button", { name: "Add to plan and Garmin" }).click();
  await expect(page.getByText("Plan changed")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Push and legs" })).toBeVisible();
  await expect(page.getByText("2 sessions added to Garmin")).toBeVisible();
  await expect(page.getByText("On Garmin", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /to Garmin$/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page.getByText("Filled in from your plan.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Bench press" }).getByLabel("Set 1 weight")).toHaveValue(/65/);
  await expect(page.getByRole("region", { name: "Bench press" })).toContainText("3 min rest between sets");
  // Nothing was typed, so there is nothing unsaved to come back to.
  await page.goto("/body/gym/new");
  await expect(page.getByText("These sets aren't saved yet.")).toHaveCount(0);

  // Body's first screen has today's and tomorrow's.
  await page.goto("/body");
  const ahead = page.locator("section").filter({ has: page.getByRole("heading", { name: "Plan", exact: true }) }).last();
  await expect(ahead.getByRole("listitem")).toHaveText([/Easy run.*Today · Done/, /Push and legs.*Tomorrow/]);

  // Asked again, it can be left as it was, or undone.
  await page.goto("/body/plan");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Change the plan").fill("I slept badly, make it easier");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  // A conversation: what was said before is still there, with what became of it, also after a look somewhere else.
  const chat = page.getByRole("log");
  await expect(chat.getByText("Push joins legs tomorrow")).toHaveCount(2);
  await page.reload();
  await expect(chat.getByText("Push and legs tomorrow, in 1h 15m")).toBeVisible();
  await expect(chat.getByText("I slept badly, make it easier")).toBeVisible();
  await expect(chat.getByText("Accepted")).toBeVisible();
  const { prompt } = await (await fetch(`http://localhost:${MOCK_PORT}/last-prompt?asked=I+slept+badly`)).json();
  expect(prompt).toMatch(/They: .*in 1h 15m.*You: .*They accepted it\./);
  // Nothing is planned any more, so there is something to suggest. It waits for an answer, also after a look somewhere else.
  const sql = postgres(DB!, { max: 1 });
  await sql`delete from app.training_sessions where user_id = ${USER.id}`;
  await sql.end();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Plan my week" }).click();
  await expect(offer).toContainText("Tomorrow: Push and legs");
  await page.reload();
  // It opens at what waits for an answer.
  await expect(page.getByText("Suggested change", { exact: true })).toBeInViewport();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Keep mine" }).click();
  await expect(offer).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Training plan" })).toBeAttached();
  await expect(offer).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Garmin's runs are in the plan as they are, with a warning before a big step", async ({ page }) => {
  await page.goto("/body/plan");
  await page.waitForLoadState("networkidle");
  const tempo = page.getByRole("button", { name: /: .*Tempo run/ });
  if (!(await tempo.count())) await page.getByRole("button", { name: "Next week" }).click();
  await tempo.click();
  await expect(page.getByRole("heading", { name: "Tempo run" })).toBeVisible();
  await expect(page.getByText(/^33% longer than your longest run/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Garmin" })).toHaveCount(0);
  // One small row until it's opened.
  await expect(page.getByRole("button", { name: "Limits and sources" })).toBeHidden();
  await page.getByRole("button", { name: "Training load" }).click();
  await page.getByRole("button", { name: "Limits and sources" }).click();
  await expect(page.getByRole("link", { name: /^Frandsen 2025/ })).toBeVisible();
});

test("the sessions Garmin doesn't have yet are added with one button", async ({ page }) => {
  const sql = postgres(DB!, { max: 1 });
  await sql`insert into app.training_sessions (user_id, day, kind, title, minutes)
    select ${USER.id}, date_trunc('week', now() + interval '7 days')::date + n, 'run', 'Extra run ' || n, 20 from generate_series(1, 3) n
    on conflict (user_id, day) do update set kind = 'run', title = excluded.title, minutes = 20, exercises = '[]', watch_id = null`;
  await sql.end();
  await page.goto("/body/plan");
  await page.waitForLoadState("networkidle");
  if (await page.getByRole("region", { name: "This week" }).count()) await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("button", { name: /Extra run 2$|Extra run 2 / }).click();
  await page.getByRole("button", { name: "Add 3 sessions to Garmin" }).click();
  await expect(page.getByText("3 sessions added to Garmin")).toBeVisible();
  await expect(page.getByText("On Garmin", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /to Garmin$/ })).toHaveCount(0);
});

test("goals work out the IPPT points still missing", async ({ page }) => {
  await page.goto("/body/plan/goals");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("radio", { name: "Plan" }).or(page.getByRole("link", { name: "Goals" })).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Award" }).click();
  await page.getByRole("option", { name: "Gold, 85 points" }).click();
  await page.getByLabel("Age on test day").fill("28");
  // One button saves the race as well, and says what stops it.
  await page.getByRole("combobox", { name: "Distance" }).click();
  await page.getByRole("option", { name: "Half marathon" }).click();
  await page.getByLabel("Goal time").fill("1:5");
  await page.getByRole("button", { name: "Save goals" }).click();
  await expect(page.getByText("Write the race’s goal time as 1:50:00, or pick No race.")).toBeVisible();
  await page.getByLabel("Goal time").fill("1:52:00");
  const now = page.getByRole("group", { name: "Current results" });
  await expect(now).toContainText("What you can do today, not your goal");
  await now.getByLabel("Push-ups, 1 min").fill("44");
  await now.getByLabel("Sit-ups, 1 min").fill("42");
  await now.getByLabel("Sit-ups, 1 min").press("Tab");
  await expect(page.getByText("Add your 2.4 km time to see your points")).toBeVisible();
  // Under ten minutes is quick, and not a mistake.
  await now.getByLabel("2.4 km run").fill("9:30");
  await expect(page.getByText("Write it as 11:30")).toHaveCount(0);
  await now.getByLabel("2.4 km run").fill("11:00");
  await expect(page.getByText("81 of 85")).toBeVisible();
  await expect(page.getByText(/^Enough for 85: \d+ push-ups/)).toBeVisible();
  await page.getByLabel("Goals, injuries and preferences").fill("Half marathon in spring, and a left knee to be careful with.");
  // Left without saving, it's still there.
  await page.reload();
  await expect(page.getByText("These goals aren't saved yet.")).toBeVisible();
  await expect(page.getByLabel("Goals, injuries and preferences")).toHaveValue(/a left knee/);
  await page.waitForLoadState("networkidle");
  // Some equipment has to say which, and a full gym says it all.
  const equipment = page.getByRole("combobox", { name: "Equipment at home" });
  await equipment.click();
  await page.getByRole("option", { name: "Some equipment" }).click();
  await page.getByRole("button", { name: "Save goals" }).click();
  await expect(page.getByText("Write what equipment you have at home.")).toBeVisible();
  await equipment.click();
  await page.getByRole("option", { name: "Full gym" }).click();
  await page.getByRole("button", { name: "Save goals" }).click();
  await page.waitForURL(/\/body\/plan\?goals=saved$/);
  await expect(page.getByRole("link", { name: /^Goals\s*Half marathon .*IPPT 81\/85$/ })).toBeVisible();
  // What was written is told to the AI with the next request.
  await page.getByLabel("Change the plan").fill("Something short");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const told = async () => (await (await fetch(`http://localhost:${MOCK_PORT}/last-prompt?asked=Something+short`)).json()).prompt as string;
  await expect.poll(told).toContain("a left knee to be careful with");
  const prompt = await told();
  expect(prompt).toContain("Now 81 points");
  expect(prompt).toContain("At home they have a full gym");
});

test("a new week begins a new chat, and what mattered before can be read and forgotten", async ({ page }) => {
  const sql = postgres(DB!, { max: 1 });
  await sql`insert into app.training_messages (user_id, week, who, said)
    values (${USER.id}, date_trunc('week', now())::date - 7, 'you', 'My knee is sore'), (${USER.id}, date_trunc('week', now())::date - 7, 'plan', 'Then Monday is for rest.')`;
  await sql`update app.training_goals set remembered = ${["Left knee was sore", "Trains after work"]} where user_id = ${USER.id}`;
  await sql.end();
  await page.goto("/body/plan");
  await expect(page.getByRole("heading", { name: "Training plan" })).toBeAttached();
  await expect(page.getByText("My knee is sore")).toHaveCount(0);
  await page.getByRole("link", { name: "Earlier weeks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Earlier weeks" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^\d+ \w+ to \d+ \w+$/ }).first().click();
  await expect(page.getByText("My knee is sore")).toBeVisible();
  await page.getByRole("button", { name: "Forget: Left knee was sore" }).click();
  await expect(page.getByText("Left knee was sore")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Trains after work")).toBeVisible();
  await expect(page.getByText("Left knee was sore")).toHaveCount(0);
});

test("Ask changes the plan too, with a card to accept", async ({ page }) => {
  const sql = postgres(DB!, { max: 1 });
  await sql`delete from app.training_sessions where user_id = ${USER.id}`;
  await sql.end();
  await page.goto("/ask");
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox").last().fill("Push and legs tomorrow please");
  await page.keyboard.press("Enter");
  const use = page.getByRole("button", { name: "Add to plan and Garmin" });
  await expect(use).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Tomorrow: Push and legs/)).toBeVisible();
  await use.click();
  await expect(page.getByText("Plan changed").first()).toBeVisible();
  // They're on their way while the card is read, and on Garmin by the time the plan is opened.
  await expect(async () => {
    await page.goto("/body/plan");
    await expect(page.getByText("On Garmin", { exact: true })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
});

test("Your week says what goes together", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("link", { name: "Your week", exact: true }).last().click();
  await page.waitForURL(/\/home\/week$/);
  const together = page.locator("section").filter({ has: page.getByRole("heading", { name: "Patterns" }) }).last();
  await expect(together.getByText(/^On nights after you train, you sleep about \d+ minutes longer\.$/)).toBeVisible();
  await expect(together).toContainText("One doesn’t have to cause the other.");
});

test("a gym session opens with the watch's recording, and back again after an edit", async ({ page }) => {
  await page.setViewportSize(ONE_PAGE);
  await page.goto("/body/gym");
  await page.getByText("Push day").click();
  await expect(page.getByRole("heading", { name: "Push day", level: 1 })).toBeVisible();
  // How long the watch says they rested, beside how long to.
  await expect(page.getByText("Set 1 · then 1:45 rest")).toBeVisible();
  await expect(page.getByText("Suggested rest 3 min, yours about 1:45")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bench press" })).toBeVisible();
  await expect(page.getByText("62.5 kg × 5", { exact: true })).toBeVisible();
  await expect(page.getByText("Best so far")).toBeVisible();
  // The figure that went up is drawn, and said in words.
  await expect(page.locator("canvas[data-symbols=best]")).toBeVisible();
  await expect(page.getByText("New best: 62.5 kg")).toBeVisible();
  const muscles = page.locator("section").filter({ has: page.getByRole("heading", { name: "Muscles worked" }) }).last();
  await expect(muscles).toContainText("Main musclesChestHelpedTriceps and shoulders");
  await expect(page.getByText("Chest, helped by triceps and shoulders")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Heart rate zones" })).toBeVisible();
  await page.getByRole("link", { name: "Edit sets" }).click();
  await expect(page.getByLabel("Set 2 weight")).toHaveValue(/62\.5/);
  await page.getByRole("button", { name: "Save workout" }).click();
  await page.waitForURL(/\/body\/gym\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Exercises" })).toBeVisible();
});

test("Trends says what changed, and reads out any week", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/body/trends");
  const standsOut = page.locator("section").filter({ has: page.getByRole("heading", { name: "Highlights" }) }).last();
  await expect(standsOut.getByRole("listitem").filter({ hasText: "Sleep" })).toContainText("Worth watching: Sleep30m less than 3 months ago");
  const weeks = page.getByRole("group", { name: /^Hours trained each week/ });
  await expect(page.getByText("This week").first()).toBeVisible();
  await weeks.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("status").filter({ hasText: "Running" })).not.toContainText("This week");
  await expect(page.getByText("The dashed line is 7 hours, the least most adults need.")).toBeVisible();
  await page.getByRole("radio", { name: "Year" }).or(page.getByRole("link", { name: "Year" })).first().click();
  await page.waitForURL(/days=365|=365/);
  expect(errors).toEqual([]);
});

test("a screen opened from another has a way back on a computer, once", async ({ page }) => {
  await page.goto("/body/activities");
  // A tab's own screens have none.
  await expect(page.getByRole("link", { name: /^Back to/ })).toHaveCount(0);
  await page.goto("/body/activities/1");
  await page.getByRole("link", { name: "Back to Activities" }).click();
  await page.waitForURL(/\/body\/activities$/);
  await page.goto("/settings/problems");
  await page.getByRole("link", { name: "Back to Settings" }).click();
  await page.waitForURL(/\/settings$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/body/activities/1");
  await expect(page.getByRole("link", { name: "Back to Activities" }).filter({ visible: true })).toHaveCount(1);
});

test("a run opens with its route, laps, zones and pace", async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(ONE_PAGE);
  await page.goto("/body/activities");
  await page.getByRole("link", { name: /^Morning run/ }).first().click();
  await expect(page.getByRole("heading", { name: "Morning run", level: 1 })).toBeVisible();
  await expect(page.getByText("Your record: Fastest 5 km, 24:31")).toBeVisible();
  await expect(page.getByText("usually 5:52 /km")).toBeVisible();
  await expect(page.getByRole("img", { name: "The shape of your route, 8.0 km" })).toBeVisible();
  await expect(page.getByRole("row", { name: /8 \(fastest\) 1\.00 km/ })).toBeVisible();
  const pace = page.getByRole("group", { name: /^Pace\./ });
  await pace.focus();
  await page.keyboard.press("Home");
  await expect(pace.getByRole("status")).toHaveText("5:35 /km 0.00 km");
  expect(errors).toEqual([]);
  await page.goto("/body/activities/999");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});

test("an older activity gets its details from Garmin as it opens", async ({ page }) => {
  await page.goto("/body/activities/5");
  await expect(page.getByRole("heading", { name: "Laps" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Getting the details from Garmin")).toHaveCount(0);

  // When Garmin doesn't answer, the summary stays and there is a way to ask again.
  await page.goto("/body/activities/9");
  await expect(page.getByText("Some details are missing")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Distance", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Laps" })).toBeVisible({ timeout: 15_000 });
});

test("a tap before the page is ready still counts", async ({ page }) => {
  // Every script takes its time, as on a first visit over a slow connection.
  await page.route("**/_next/static/chunks/**", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/study", { waitUntil: "commit" });
  const tab = page.getByRole("button", { name: "Tasks", exact: true });
  await tab.click();
  expect(await tab.evaluate((el) => Object.keys(el).length), "tapped too late to test anything").toBe(0);
  await expect(page.getByRole("heading", { name: "Tasks", level: 1 })).toBeVisible();
});

test("a failure shows a reference that Settings can explain", async ({ page }) => {
  await page.goto("/body/gym");
  await page.getByText("Push day").click();
  await page.getByRole("link", { name: "Edit sets" }).click();
  await page.getByLabel("Set 1 weight").fill("666");
  await page.getByRole("button", { name: "Save workout" }).click();
  const shown = page.getByText(/Couldn't save the workout\. Body's server ran into a problem\. Reference \w{6}\./);
  await expect(shown).toBeVisible();
  const code = /Reference (\w{6})/.exec((await shown.textContent())!)![1];

  // One that only the browser saw is kept too.
  await page.evaluate(() => void setTimeout(() => { throw new Error("A button broke for ada@example.com"); }));

  await expect(async () => {
    await page.goto("/settings/problems");
    await expect(page.getByText("A button broke for [email]").first()).toBeVisible({ timeout: 1000 });
  }).toPass();
  const row = page.getByRole("listitem").filter({ hasText: `Reference ${code}` });
  await row.getByText("Technical details").click();
  await expect(row.getByText(/PUT \/gym\/workouts\/\S+ answered 500/)).toBeVisible();
  await page.getByRole("button", { name: "Clear the list" }).click();
  await expect(page.getByText("Nothing has gone wrong in the last 30 days.")).toBeVisible();
});

test("bodyweight turns Strength from calibrating into a score", async ({ page }) => {
  await page.goto("/body/stats/strength");
  await expect(page.getByText("Needs weight")).toBeVisible();
  await page.getByLabel("Your bodyweight").fill("75");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("+2 since last week")).toBeVisible();
});

test("time spent on an article is recorded", async ({ page }) => {
  await page.goto(`/feeds?view=all&article=${ARTICLE.id}`);
  await expect(page.getByRole("heading", { name: ARTICLE.title }).last()).toBeVisible();
  await page.waitForTimeout(2200);
  // Leaving the reader is what reports the time.
  await page.getByRole("link", { name: "Home" }).click();
  await page.waitForURL("**/home");
  await expect
    .poll(async () => {
      const rows = await sql`select active_seconds as s, title from reading_sessions
                             where user_id = ${USER.id} and item_id = ${ARTICLE.id}`;
      return rows.length === 1 && rows[0].s >= 2 && rows[0].title === ARTICLE.title;
    })
    .toBe(true);
});

test("reading time cannot be reported for someone else's item", async ({ page }) => {
  const id = "e2e00000-0000-4000-8000-00000000dead";
  const day = new Date().toISOString().slice(0, 10);
  const res = await page.request.post("/api/reading", {
    data: { entries: [{ kind: "article", id, day, seconds: 60 }] },
  });
  expect(res.status()).toBe(200);
  expect(await sql`select 1 from reading_sessions where item_id = ${id}`).toHaveLength(0);
});

// What someone typed must survive a stray tap.
test("a note half typed in quick capture is still there when it opens again", async ({ page }) => {
  await page.goto("/today");
  await page.getByRole("heading", { level: 1 }).waitFor();
  const note = page.getByLabel("Note", { exact: true });
  await expect(async () => {
    await page.keyboard.press("c");
    await expect(note).toBeVisible({ timeout: 1000 });
  }).toPass();
  await note.fill("Half a thought");
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  await page.keyboard.press("c");
  await expect(note).toHaveValue("Half a thought");
});

test("sets typed before saving are still there after leaving the screen", async ({ page }) => {
  await page.goto("/body/gym/new");
  await expect(page.getByText("Checking Garmin")).toBeHidden({ timeout: 15_000 });
  await page.getByRole("button", { name: "Add an exercise" }).click();
  await page.getByRole("option").first().click();
  const reps = page.getByLabel("Set 1 reps").last();
  await reps.fill("7");
  await reps.blur();
  await page.goto("/home");
  await page.goto("/body/gym/new");
  await expect(page.getByText("Picked up where you left off")).toBeVisible();
  await expect(page.getByLabel("Set 1 reps").last()).toHaveValue(/7/);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("Set 1 reps")).toHaveCount(0);
});

test("a transaction and a question half typed come back, and clear once done", async ({ page }) => {
  await page.goto("/money/accounts/new?for=transaction");
  await expect(page.getByText("Every payment belongs to an account")).toBeVisible();
  await page.getByLabel("Name").fill("Draft test");
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL(/transactions\/new/);
  await page.getByLabel("Paid to").fill("Half typed");
  await page.goto("/ask");
  await page.locator("textarea").first().fill("How far did I");
  await page.goto("/money/transactions/new");
  await expect(page.getByLabel("Paid to")).toHaveValue("Half typed");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("Paid to")).toHaveValue("");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Add a payment" })).toBeVisible();
  await expect(page.getByText("Picked up where you left off")).toHaveCount(0);
  await page.goto("/ask");
  await expect(page.locator("textarea").first()).toHaveValue("How far did I");
});

test("a new note opens ready to name, and an untouched one leaves nothing behind", async ({ page }) => {
  const untitled = () => sql`select count(*)::int as n from directory_items where user_id = ${USER.id} and title = 'Untitled note'`;
  const [{ n: before }] = await untitled();
  await page.goto("/directory?scope=all");
  await page.getByRole("button", { name: "New note" }).first().click();
  await page.waitForURL(/item=/);
  await expect(page.locator('input[aria-label="Title"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Home", exact: true }).first().click();
  await page.waitForURL(/\/home/);
  await expect.poll(async () => (await untitled())[0].n).toBe(before);

  // Nor does one left before it has loaded.
  await page.route("**/api/directory/*", (route) => setTimeout(() => void route.continue().catch(() => {}), 4000));
  await page.goto("/directory?scope=all");
  await page.getByRole("button", { name: "New note" }).first().click();
  await page.waitForURL(/item=/);
  await page.getByRole("link", { name: "Home", exact: true }).first().click();
  await page.waitForURL(/\/home/);
  await expect.poll(async () => (await untitled())[0].n).toBe(before);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("the tab bar, sections and action button work", async ({ page }) => {
    await page.goto("/home");
    const tabs = page.getByRole("navigation", { name: "Tabs" });
    await expect(tabs.getByRole("link")).toHaveText(["Home", "Body", "Mind", "Money", "Ask"]);

    await tabs.getByRole("link", { name: "Mind" }).click();
    await page.waitForURL("**/today");
    await page.getByRole("radio", { name: "Feeds" }).click();
    await page.waitForURL("**/feeds");
    await page.getByRole("radio", { name: "Directory" }).click();
    await page.waitForURL("**/directory");
    // Not the list's own button of that name.
    await tabs.getByRole("button", { name: "New note", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await tabs.getByRole("link", { name: "Ask" }).click();
    await page.waitForURL("**/ask");
    await expect(page.getByRole("button", { name: "New note", exact: true })).toHaveCount(0);
  });

  test("no screen scrolls sideways", async ({ page }) => {
    for (const path of ["/home", "/home/check-in", "/home/week", "/home/skills/new", "/body", "/body/plan", "/body/plan/goals", "/body/plan/chats", "/body/gym", "/body/gym/new", "/body/activities", "/body/activities/1", "/body/activities/2", "/body/activities/4", "/body/activities/upload", "/body/trends", "/body/stats/strength", "/today", "/feeds", "/directory", "/ask", "/study", "/money", "/money/transactions", "/money/budgets", "/money/savings", "/money/rules", "/money/alerts", "/money/investments", "/money/investments/ibkr"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
