import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { DEFAULT_MODEL, FORWARD_TOKEN, INBOUND_EMAIL_SECRET, MOCK_PORT, MONEY_USER, PASSWORD } from "./fixtures.mjs";

// Money from first open to a filed bank alert, in order: each step needs the last.
test.describe.configure({ mode: "serial" });
test.skip(!process.env.E2E_DATABASE_URL, "needs E2E_DATABASE_URL");

let page: Page;
const errors: string[] = [];
test.beforeAll(async ({ browser }) => {
  // Not the server's time zone: a time written in the wrong one breaks the page as it starts.
  page = await browser.newPage({ timezoneId: "Asia/Singapore" });
  // Kept in the log: after a crash the page only says that there was one.
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(`page error at ${page.url()}: ${err.stack}`);
  });
  await page.goto("/login");
  await page.getByLabel("Email").fill(MONEY_USER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/home/);
});
test.afterAll(() => page.close());

const now = new Date();
/**
 * The day it is for this person, which in Singapore changes at 4 pm UTC. Asked
 * for each email: one dated before the account was opened wouldn't count.
 */
const today = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Singapore" });
const mail = (id: string, text: string) => ({
  envelope: { to: `hook+${FORWARD_TOKEN}@example.com`, from: "someone@gmail.com" },
  headers: {
    from: "DBS <ibanking.alert@dbs.com>",
    subject: "Transaction Alerts",
    message_id: `<${id}@dbs>`,
    date: new Date().toUTCString(),
  },
  plain: text,
});
const post = (data: unknown, secret = INBOUND_EMAIL_SECRET) =>
  page.request.post("/api/inbound/email", {
    data,
    headers: { Authorization: `Basic ${Buffer.from(`money:${secret}`).toString("base64")}` },
  });
const paid = (amount: string, card: string) =>
  `Date & Time: ${today()} 00:01 (SGT)\nAmount: SGD${amount}\nFrom: DBS/POSB card ending ${card}\nTo: CORNER STALL SINGAPORE SGP`;
const account = () => page.getByRole("link", { name: /DBS card/ });
/** Balances are hidden until asked for, with the net worth. */
async function holds(amount: string) {
  await expect(account()).toContainText("Hidden");
  await page.getByRole("button", { name: "Show net worth and balances" }).click();
  await expect(account()).toContainText(amount);
}

test("setup asks for accounts first, then offers alerts", async () => {
  await page.goto("/money");
  await expect(page.getByRole("heading", { name: "Set up Money" })).toBeVisible();
  await page.getByRole("link", { name: "Add an account" }).click();
  await page.getByLabel("Name").fill("DBS card");
  await page.getByLabel("Balance today").fill("1000");
  await page.getByLabel("Last 4 digits").fill("1234");
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL("**/money");
  await holds("$1,000.00");
  // Past months can wait.
  await expect(page.getByRole("link", { name: "Import from my bank" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("link", { name: "Set up", exact: true }).click();
  // One step is open at a time, and the place is kept for someone who leaves for Gmail.
  await expect(page.getByText("Turn on email for card payments")).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText(`hook+${FORWARD_TOKEN}@example.com`)).toBeVisible();
  await expect(page.getByText("Turn on email for card payments")).toHaveCount(0);
  // Each bank has its own search for Gmail.
  const step = page.getByRole("button", { name: /Tell Gmail which emails to send/ });
  await step.click();
  await expect(page.getByText(/^from:\(ibanking\.alert@dbs\.com/)).toBeVisible();
  await page.getByRole("radio", { name: "UOB" }).click();
  await expect(page.getByText(/^from:unialerts@uobgroup\.com/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Gmail with the search" })).toHaveAttribute("href", /unialerts/);
  await page.getByRole("button", { name: /Give Gmail your address/ }).click();
  await page.reload();
  await expect(page.getByText(`hook+${FORWARD_TOKEN}@example.com`)).toBeVisible();
});

test("a test shows how far a forwarded email gets, and adds nothing", async () => {
  await expect(page.getByText("Nothing has arrived yet", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Send a test" }).click();
  await expect(page.getByText("Waiting for your email…")).toBeVisible();
  const sent = mail("test", `---------- Forwarded message ---------\nFrom: <ibanking.alert@dbs.com>\nSubject: Card Transaction Alert\nTo: <me@example.com>\n\n${paid("8.00", "1234")}`);
  sent.headers.from = "Me <me@example.com>";
  expect((await post(sent)).status()).toBe(200);
  // The screen looks again by itself.
  await expect(page.getByText(/was read correctly/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/A real one would go into DBS card/)).toBeVisible();
  await page.goto("/money");
  await holds("$1,000.00");
});

test("the inbound address needs its secret", async () => {
  expect((await post(mail("x", "Amount: SGD1.00"), "wrong")).status()).toBe(401);
  expect((await post({ hello: 1 })).status()).toBe(400);
});

test("a bank alert becomes a transaction, and one tap files it", async () => {
  // Sent twice, booked once.
  for (let i = 0; i < 2; i++) expect((await post(mail("one", paid("12.50", "1234")))).status()).toBe(200);
  // And again under another ID, as a mail server does when it tries twice.
  expect((await post(mail("one-again", paid("12.50", "1234")))).status()).toBe(200);

  await page.goto("/money/transactions?review=1");
  const row = page.getByRole("region", { name: "Corner Stall" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("12.50");
  await row.getByRole("button", { name: /^Category for/ }).click();
  await page.getByRole("option", { name: "Food & drink" }).click();
  await expect(page.getByText("All clear.")).toBeVisible();

  await page.goto("/money");
  await holds("$987.50");
  await expect(page.getByRole("link", { name: "Food & drink" })).toBeVisible();
});

test("an alert for an unknown card waits, and changes no balance", async () => {
  await post(mail("two", paid("5.00", "9999")));
  await page.goto("/money");
  await holds("$987.50");
  await page.goto("/money/transactions?review=1");
  await expect(page.getByText("Which account ends in 9999?")).toBeVisible();
  await page.getByRole("link", { name: "Add it" }).click();
  await expect(page.getByLabel("Paid to")).toHaveValue("Corner Stall");
  await page.getByRole("combobox", { name: "Account" }).click();
  await page.getByRole("option", { name: "DBS card" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("All clear.")).toBeVisible();
  await page.goto("/money");
  await holds("$982.50");
});

test("a transaction can be added by hand and deleted", async () => {
  await page.goto("/money/transactions/new");
  await page.getByLabel("Amount").fill("20");
  await page.getByLabel("Paid to").fill("Hawker stall");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL("**/money/transactions");
  await page.getByRole("link", { name: /Hawker stall/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/money/transactions");
  await expect(page.getByRole("link", { name: /Hawker stall/ })).toHaveCount(0);
});

test("one that seems to be here already is asked about, not added twice", async () => {
  await page.goto("/money/transactions/new");
  await page.getByLabel("Amount").fill("12.50");
  await page.getByLabel("Paid to").fill("Corner Stall");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("This may be here already")).toBeVisible();
  await page.getByRole("button", { name: "Don't add it" }).or(page.getByRole("link", { name: "Don't add it" })).click();
  await page.waitForURL("**/money/transactions");
  await expect(page.getByRole("link", { name: /Corner Stall.*12\.50/ })).toHaveCount(1);
});

test("everything here can be downloaded by the person it's about, and nobody else", async ({ browser }) => {
  const sheet = await page.request.get("/api/export/transactions");
  expect(sheet.headers()["content-disposition"]).toContain("attachment");
  expect(await sheet.text()).toContain("Corner Stall");
  const all = await (await page.request.get("/api/export/data")).json();
  expect(all.money.transactions.length).toBeGreaterThan(1);
  expect(all.about.sample).toBeUndefined();
  expect(JSON.stringify(all)).not.toContain(FORWARD_TOKEN);
  expect(all.body.activities.length).toBeGreaterThan(50);

  const stranger = await browser.newContext();
  for (const path of ["data", "transactions"]) {
    const said = await stranger.request.get(`/api/export/${path}`, { maxRedirects: 0 });
    expect([307, 401], path).toContain(said.status());
  }
  await stranger.close();
});

/** Cuts the next reply to a save, and then the line goes dead. */
const cutReply = (when: "before" | "after") =>
  page.evaluate((when) => {
    const real = window.fetch;
    window.fetch = async (...args) => {
      const res = await real(...args);
      if (!new Headers(args[1]?.headers).has("next-action")) return res;
      const all = new Uint8Array(await res.arrayBuffer());
      const answer = new TextDecoder("latin1").decode(all).indexOf('"ok":true');
      const at = when === "before" ? answer - 200 : answer + 400;
      const part = new ReadableStream({
        start(c) {
          c.enqueue(all.slice(0, at));
          setTimeout(() => c.error(new TypeError("network error")), 50);
        },
      });
      return new Response(part, { status: res.status, headers: res.headers });
    };
  }, when);

test("a connection that drops around the answer costs nothing, and nothing is saved twice", async () => {
  const kiosk = page.getByRole("link", { name: /Tunnel kiosk/ });
  const add = async () => {
    await page.goto("/money/transactions/new");
    await page.getByLabel("Amount").fill("7");
    await page.getByLabel("Paid to").fill("Tunnel kiosk");
  };
  await add();
  await cutReply("after");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // The page after it opens by itself, with the payment there once.
  await expect(page.getByRole("heading", { name: "Payments", level: 1 })).toBeVisible();
  await expect(kiosk).toHaveCount(1);
  await kiosk.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/money/transactions");
  await expect(kiosk).toHaveCount(0);

  // Without the answer nobody knows, so it says that, and catches the second one.
  await add();
  // It reopens a page by itself only once in 15 seconds.
  await page.evaluate(() => sessionStorage.clear());
  await cutReply("before");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("This may already be saved")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("This may be here already")).toBeVisible();
  await page.getByRole("button", { name: "Don't add it" }).click();
  await page.waitForURL("**/money/transactions");
  await expect(kiosk).toHaveCount(1);
  await kiosk.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/money/transactions");
  await expect(kiosk).toHaveCount(0);
});

test("Home hides amounts until asked, and remembers the choice", async () => {
  await page.goto("/home");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Daily result" })).toBeVisible();
  await expect(main.getByText("Set a budget")).toBeVisible();
  await expect(main.getByText(/\$\d/)).toHaveCount(0);
  // Not in what a screen reader is told either.
  await expect(main.getByRole("button", { name: /: amount hidden$/ })).toHaveCount(7);
  const saved = page.waitForResponse((r) => r.request().method() === "POST");
  await main.getByRole("button", { name: "Show amounts" }).click();
  // For a second it's there twice: settling, and as it is for a screen reader.
  await expect(main.getByText(/^−\$\d/)).toHaveCount(1);
  await expect(main.getByText(/^−\$\d/)).toBeVisible();
  await saved;
  await page.reload();
  await expect(main.getByRole("button", { name: "Hide amounts" })).toBeVisible();
  await expect(main.getByText(/^−\$\d/)).toBeVisible();
});

/** Opens the list of holdings, once a broker's first ones are in. */
const holdings = (on: Page) => on.getByRole("radio", { name: "Holdings" }).click({ timeout: 20_000 });

test("a holding opens with its price, trades and dividends", async () => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1, connection: { search_path: "app,public" } });
  const u = MONEY_USER.id;
  const ago = (n: number) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });
  try {
    const [{ id }] = await sql`insert into accounts (user_id, name, kind, currency, broker_account_id)
                               values (${u}, 'IBKR 4567', 'investment', 'SGD', 'U1234567') returning id`;
    await sql`insert into account_balances (user_id, account_id, day, balance)
              values (${u}, ${id}, ${ago(1)}, 5000), (${u}, ${id}, ${ago(0)}, 5100)`;
    await sql`insert into holdings (user_id, account_id, external_id, symbol, name, currency, quantity, price, value, cost, fx_to_account, day)
              values (${u}, ${id}, '77', 'VWRA', 'VANG FTSE AW', 'USD', 20, 150, 3000, 2800, 1.35, ${ago(0)}),
                     (${u}, ${id}, '88', 'D05', 'DBS GROUP HOLDINGS LTD', 'SGD', 20, 52.5, 1050, 0, 1, ${ago(0)})`;
    for (let n = 0; n < 12; n++) {
      await sql`insert into holding_days (user_id, account_id, external_id, day, quantity, price, fx_to_account)
                values (${u}, ${id}, '77', ${ago(n)}, 20, ${150 - n * 0.8 + 2 * Math.sin(n)}, 1.35)`;
    }
    await sql`insert into trades (user_id, account_id, external_id, day, symbol, name, side, quantity, price, fee, currency)
              values (${u}, ${id}, 't1', ${ago(120)}, 'VWRA', 'VANG FTSE AW', 'buy', 12, 138, 1.7, 'USD'),
                     (${u}, ${id}, 't2', ${ago(40)}, 'VWRA', 'VANG FTSE AW', 'buy', 8, 143, 1.7, 'USD')`;
    await sql`insert into investment_flows (user_id, account_id, external_id, day, kind, amount, description)
              values (${u}, ${id}, 'f1', ${ago(60)}, 'dividend', 12.4, 'VWRA(IE00BK5BQT80) CASH DIVIDEND USD 0.77 PER SHARE'),
                     (${u}, ${id}, 'f2', ${ago(60)}, 'tax', -1.86, 'VWRA(IE00BK5BQT80) CASH DIVIDEND USD 0.77 PER SHARE - TAX')`;

    await sql`insert into trades (user_id, account_id, external_id, day, symbol, name, side, quantity, price, fee, currency, realised)
              values (${u}, ${id}, 't3', ${ago(20)}, 'CHIP', 'CHIP MAKER', 'sell', 3, 40, 1, 'SGD', 25)`;

    await page.goto("/money/investments");
    const part = (name: string) => page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) }).last();
    // Beside a world index, until that is switched off. The choice stays.
    await expect(part("Return")).toContainText("+2.0%");
    await expect(part("Return").getByText("Value vs index")).toBeVisible();
    await expect(part("Return").getByText("…")).toHaveCount(0);
    const kept = page.waitForResponse((r) => r.url().endsWith("/api/preferences") && r.request().method() === "PUT");
    await part("Return").getByRole("switch", { name: "Compare with world index" }).click();
    await expect(part("Return").getByText("Value vs index")).toHaveCount(0);
    await kept;
    await page.reload();
    await expect(part("Return").getByRole("term").first()).toHaveText("Your return");
    await expect(part("Return").getByText("Value vs index")).toHaveCount(0);
    await expect(part("Gain")).toContainText(/Currency effect[+−]\$/);
    await expect(part("Gain")).toContainText("Without D05, whose cost isn’t known.");

    await page.getByRole("radio", { name: "Activity" }).click();
    await expect(part("Dividends")).toContainText("Next expected");
    await expect(part("Sales")).toContainText("+$25");
    await expect(part("Purchases").getByRole("listitem")).toHaveCount(2);

    // The targets have to add up before they can be saved.
    await page.getByRole("radio", { name: "Holdings" }).click();
    await part("Allocation").getByRole("link", { name: "Edit" }).click();
    await page.waitForURL("**/money/investments/allocation");
    await page.waitForLoadState("networkidle");
    const aim = (name: string) => page.getByRole("spinbutton", { name }).or(page.getByRole("textbox", { name }));
    await aim("Shares").fill("70");
    await aim("Shares").press("Tab");
    await expect(page.getByText("Total 70%, 30% left")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await aim("Cash").fill("30");
    await aim("Cash").press("Tab");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForURL("**/money/investments");
    await expect(part("Allocation")).toContainText("Target 70%");

    await page.getByRole("link", { name: /^VWRA/ }).click();
    await expect(page.getByRole("heading", { name: "VWRA", level: 1 })).toBeVisible();
    await expect(page.getByText("+$270 (+7.1%) on what you paid")).toBeVisible();
    await expect(page.getByText("Bought 12", { exact: true })).toBeVisible();
    await expect(page.getByText("$1.86 tax taken")).toBeVisible();
    await expect(page.getByText(/^The dashed line is your average cost\. Circles are days you traded\./)).toBeVisible();
    const chart = page.getByRole("group", { name: /^Price of VWRA/ });
    await chart.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("img", { name: /bought/ })).toHaveCount(0);
    await expect(chart.getByRole("status")).toContainText("US$");
    // Yahoo's year of prices, with the trades on it, and its figures beside the broker's.
    await expect(page.getByText("Prices from Yahoo Finance.")).toBeVisible();
    await expect(page.getByRole("table", { name: "Price of VWRA" })).toContainText("bought 12");
    const market = page.locator("section").filter({ has: page.getByRole("heading", { name: "In the market" }) }).last();
    await expect(market).toContainText("Vanguard FTSE All-World UCITS ETF");
    await expect(market).toContainText("Yahoo Finance and IBKR agree on the price for");
    await expect(market).toContainText("US$1.50 a share");
    await expect(market.getByRole("link", { name: /VWRA\.L on Yahoo Finance/ })).toHaveAttribute("href", "https://finance.yahoo.com/quote/VWRA.L");
    await page.getByRole("radio", { name: "5 years" }).click();
    await page.waitForURL(/span=5y/);
    await expect(page.getByText("Prices from Yahoo Finance.")).toBeVisible();

    // Someone else's address, or a wrong one, finds nothing.
    for (const path of [`${id}_99`, `${u}_77`, "nonsense"]) {
      await page.goto(`/money/investments/${path}`);
      await expect(page.getByRole("heading", { name: "Nothing here" }), path).toBeVisible();
    }
    // The broker sent no cost for this one, and there are no trades to work it out from.
    await page.goto(`/money/investments/${id}_88`);
    await expect(page.getByText(/on what you paid/)).toHaveCount(0);
    // Yahoo has this symbol, but at a price that can't be the same thing.
    await expect(page.getByText("Yahoo Finance has nothing with this symbol, currency and price, so only IBKR’s figures are here.")).toBeVisible();
    await page.getByRole("textbox", { name: /^Average cost per share/ }).or(page.getByRole("spinbutton", { name: /^Average cost per share/ })).fill("45");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("+$150 (+16.7%) on what you paid")).toBeVisible();
    await expect(page.getByText(/^You entered the average cost/)).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/money/investments/${id}_77`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("link", { name: "Back to Investments" }).click();
    await page.waitForURL("**/money/investments");
  } finally {
    await sql.end();
  }
});

test("IBKR is set up one step at a time, and only the last one asks for the key", async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/money/investments");
  await page.getByRole("link", { name: "Connect IBKR" }).click();
  await page.waitForURL("**/money/investments/ibkr");
  await expect(page.getByRole("heading", { level: 1, name: "Connect IBKR" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open IBKR" })).toHaveAttribute("target", "_blank");
  const next = page.getByRole("button", { name: "Next step" });
  for (let i = 0; i < 4; i++) await next.click();
  await page.getByLabel("Query ID").fill("123456");
  await next.click();
  await expect(page.getByText("Generate New Token")).toBeVisible();
  await next.click();
  // The number typed two steps ago isn't asked for again.
  await expect(page.getByLabel("Query ID")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Connect", exact: true })).toBeDisabled();
  await page.getByLabel("Token", { exact: true }).fill("not-a-real-token");
  await expect(page.getByRole("button", { name: "Connect", exact: true })).toBeEnabled();
  await page.goto("/money/investments");
});

test("Tiger connects by a code approved on its own page, and never by password", async () => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1, connection: { search_path: "app,public" } });
  try {
    for (const [currency, rate] of [["USD", 1.1], ["HKD", 8.8], ["SGD", 1.5]] as const) {
      await sql`insert into fx_rates (currency, day, per_euro) values (${currency}, ${now.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" })}, ${rate}) on conflict do nothing`;
    }
  } finally {
    await sql.end();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/money/investments");
  await page.getByRole("button", { name: "Connect Tiger" }).click();
  await expect(page.getByText("TGR-4821")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Tiger" })).toHaveAttribute("href", /approve\?code=TGR-4821$/);
  await expect(page.getByRole("status").getByText(/^Waiting for you to approve it/)).toBeVisible();
  // The pretend Tiger approves it by itself, and the page moves on.
  await holdings(page);
  await expect(page.getByRole("link", { name: /^AAPL/ })).toBeVisible();
  await expect(page.getByText(/^Updated \d/)).toBeVisible();
  await expect(page.getByText("TGR-4821")).toHaveCount(0);

  await page.getByRole("link", { name: /^00700/ }).click();
  await expect(page.getByText(/^Tiger doesn't say what you paid, and some of it/)).toBeVisible();

  await page.goto("/money/investments");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Connect Tiger" })).toBeVisible();
  await holdings(page);
  await expect(page.getByRole("link", { name: /^AAPL/ })).toBeVisible();
});

test("moomoo connects on its own page, which sends people back here", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/money/investments");
  await page.getByRole("button", { name: "Connect moomoo" }).click();
  await expect(page.getByText(/Leave trade:write off/)).toBeVisible();
  // The pretend moomoo says yes and sends its tab straight back.
  const [tab] = await Promise.all([page.context().waitForEvent("page"), page.getByRole("link", { name: "Open moomoo" }).click()]);
  await holdings(tab);
  await expect(tab.getByRole("link", { name: /^VOO/ })).toBeVisible({ timeout: 20_000 });
  expect(new URL(tab.url()).pathname + new URL(tab.url()).search).toBe("/money/investments");
  await tab.close();
  // The tab that was waiting has moved on by itself.
  await holdings(page);
  await expect(page.getByRole("link", { name: /^VOO/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Leave trade:write off/)).toHaveCount(0);

  await page.getByRole("link", { name: /^VOO/ }).click();
  await expect(page.getByText("US$500.00").first()).toBeVisible();

  // An old link, or one that isn't this person's, changes nothing.
  await page.goto("/money/investments/moomoo?state=made-up&code=made-up");
  await expect(page.getByRole("link", { name: "Back to Investments" }).or(page.getByRole("link", { name: /^VOO/ }))).toBeVisible();
  await page.goto("/money/investments");
  const row = page.locator("div").filter({ has: page.getByRole("heading", { name: "moomoo", level: 3 }) }).last();
  await expect(row.or(page.getByRole("heading", { name: "Brokers" })).first()).toBeVisible();
});

test("someone who doesn't run the app gets the default AI model, whatever their browser asks for", async () => {
  await page.goto("/settings?section=assistant");
  await expect(page.getByText("Flashcards and quizzes").first()).toBeVisible();
  await expect(page.getByText("AI model", { exact: true })).toHaveCount(0);
  await page.goto("/ask");
  await expect(page.getByRole("textbox").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Model:/ })).toHaveCount(0);
  const asked = "Is the model mine to pick?";
  const res = await page.request.post("/api/ask", { data: { question: asked, model: "claude-opus-4-7" } });
  expect(await res.text()).toContain("line up");
  const sent = await (await page.request.get(`http://localhost:${MOCK_PORT}/last-prompt`, { params: { asked } })).json();
  expect(sent.model).toBe(DEFAULT_MODEL);
});

test("signing in goes on to the address someone was sent to, all of it", async ({ request }) => {
  const res = await request.get("/money/investments/moomoo?state=s&code=c", { maxRedirects: 0, headers: { cookie: "" } });
  expect(new URL(res.headers().location, "http://localhost").searchParams.get("redirect")).toBe("/money/investments/moomoo?state=s&code=c");
});

test("a bank's file fills in past months once, and can be taken back", async () => {
  const card = "4111-1111-1111-1234";
  const ago = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const words = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Singapore" }).replace("Sept", "Sep");
  const ride = (n: number) => {
    const on = words(ago(n)).slice(0, 6).replace(" ", "").toUpperCase();
    return `${words(ago(n))},UMC-S,PEDAL CO SINGAPORE SGP ${on} ${card} 00${n},PEDAL CO SINGAPORE SGP ${on},${card},${n},Settled,1.5,`;
  };
  const csv = [
    "Account Details For:,Test Savings 100-20030-4",
    `Statement as at:,${words(ago(30))}`,
    "Available Balance:,SGD 900.00",
    "Transaction Date,Transaction Code,Description,Transaction Ref1,Transaction Ref2,Transaction Ref3,Status,Debit Amount,Credit Amount",
    ...[40, 41, 42].map(ride),
    `${words(ago(45))},SAL,EMPLOYER,EMPLOYER,,,Settled,,2500`,
    `${words(ago(0))},ICT,PayNow Transfer 1234567 To: HILLSIDE CHURCH OTHR x,PayNow Transfer 1234567,To: HILLSIDE CHURCH,OTHR x,Settled,250,`,
    `${words(ago(41))},MST,HAPPY NOODLES,HAPPY NOODLES,,,Settled,6,`,
  ].join("\n");
  const choose = (name: string, text: string) =>
    page.locator('input[type="file"]').setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/money/transactions");
  await page.getByRole("link", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import payments", level: 1 })).toBeVisible();
  await choose("notes.csv", "a,b\n1,2");
  await expect(page.getByText(/doesn't look like a bank's transaction history/)).toBeVisible();

  // The card's ending says which account it is.
  await choose("history.csv", csv);
  const file = page.getByRole("region", { name: "history.csv" });
  await expect(file).toContainText("6 payments");
  await expect(file).toContainText("$2,500.00 in, $260.50 out");
  await expect(file).toContainText("DBS card");
  await page.getByRole("button", { name: "Add 6 payments" }).click();
  await expect(page.getByText("Added 6 payments")).toBeVisible();

  await expect(page.getByText(/^3 were filed by the name of the place/)).toBeVisible();

  // Tithes went where they belong, and noodles somewhere else than its owner wants.
  await page.getByRole("link", { name: "Check them" }).click();
  await expect(page.getByRole("heading", { name: "Filed for you", level: 1 })).toBeVisible();
  await page.getByRole("region", { name: "Tithes" }).getByRole("button", { name: /Tithes/ }).click();
  await expect(page.getByText("Hillside Church", { exact: true }).first()).toBeVisible();
  await page.getByRole("region", { name: "Food & drink" }).getByRole("button", { name: /Food & drink/ }).first().click();
  await page.getByRole("button", { name: "Category for Happy Noodles" }).click();
  await page.getByRole("option", { name: "Fun" }).click();
  await expect(page.getByRole("region", { name: "Food & drink" })).toHaveCount(0);

  // Put back, and filed again with one tap.
  await page.getByRole("button", { name: "Put them all back" }).click();
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Put back" }).click();
  await page.waitForURL(/review=1/);
  await page.getByRole("button", { name: "File 1 for me" }).click();
  await expect(page.getByText("The app filed 1 for you")).toBeVisible();
  await page.getByRole("link", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "All correct" }).click();
  await page.waitForURL("**/money/transactions");

  await page.goto("/money");
  const tithes = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tithes" }) }).last();
  await expect(tithes).toContainText("$250");
  await expect(tithes).toContainText("Not counted in your spending.");
  await expect(page.locator("section").filter({ has: page.getByRole("heading", { name: "Spent this month" }) }).last()).not.toContainText("250");

  await page.goto("/money/transactions?review=1");
  const place = page.getByRole("region", { name: "Pedal Co" });
  await expect(place).toContainText("3 payments");
  await place.getByRole("button", { name: /^Category for all 3/ }).click();
  await page.getByRole("option", { name: "Transport" }).click();
  await expect(place).toHaveCount(0);

  // The same payments, added up by month, year and place.
  await page.goto("/money");
  await page.getByRole("link", { name: "Insights", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await page.getByRole("radio", { name: "Year" }).or(page.getByRole("button", { name: "Year", exact: true })).click();
  await page.waitForURL(/by=year/);
  await page.goto(`/money/insights?by=week&at=${ago(41).toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" })}`);
  await expect(page.getByRole("link", { name: "Transport", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Money in" }).getByText(/^\$\d/).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Where it went" })).toContainText(/Transport\s*\$\d/);
  await expect(page.getByRole("link", { name: /^Happy Noodles/ }).first()).toContainText("$6");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "The week after" }).click();
  await expect(page.getByRole("link", { name: /^Happy Noodles/ })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("link", { name: /^Happy Noodles/ }).first()).toBeVisible();
  await page.getByRole("link", { name: "See every payment in this week" }).click();
  await page.waitForURL(/from=\d{4}-\d\d-\d\d&to=/);
  await expect(page.getByRole("link", { name: /Happy Noodles/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.waitForURL("**/money/transactions");

  await page.goto("/money/transactions/import");
  // A page that is still starting misses the file, so choose until it's taken.
  const add = page.getByRole("button", { name: "Add 6 payments" });
  await expect(async () => {
    await choose("again.csv", csv);
    await expect(add).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await add.click();
  await expect(page.getByText("Nothing new to add")).toBeVisible();
  await expect(page.getByText("6 were already in Money, so they were skipped.")).toBeVisible();

  await page.getByRole("button", { name: "Remove the import into DBS card" }).click();
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("heading", { name: "Imported so far" })).toHaveCount(0);
  await page.goto("/money/transactions?q=Pedal");
  await expect(page.getByText("Nothing matches.")).toBeVisible();
});

test("net worth is hidden until asked for, and again after leaving", async () => {
  await page.goto("/money");
  const worth = page.locator("section").filter({ has: page.getByRole("heading", { name: "Net worth" }) }).last();
  await expect(worth.getByText("Hidden").first()).toBeAttached();
  await expect(worth.getByText(/\$\d/)).toHaveCount(0);
  await worth.getByRole("button", { name: "Show net worth" }).click();
  await expect(worth.getByText(/\$\d/).first()).toBeVisible();
  await worth.getByRole("button", { name: "Hide net worth" }).click();
  await expect(worth.getByText(/\$\d/)).toHaveCount(0);
  await worth.getByRole("button", { name: "Show net worth" }).click();
  await page.reload();
  await expect(worth.getByRole("button", { name: "Show net worth" })).toBeVisible();
  await expect(worth.getByText(/\$\d/)).toHaveCount(0);
});

test("a savings goal is added, moved along and deleted", async () => {
  const goal = page.getByRole("link", { name: /^New guitar/ });
  await page.getByRole("link", { name: "Add goal" }).click();
  await page.getByLabel("Name").fill("New guitar");
  await page.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByText("Enter how much you want to save.")).toBeVisible();
  await page.getByRole("spinbutton", { name: "How much" }).fill("800");
  await page.getByRole("spinbutton", { name: "Saved so far" }).fill("200");
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.waitForURL("**/money");
  await expect(page.getByText("25%, $600 to go")).toBeVisible();
  await goal.click();
  await page.waitForURL(/\/money\/goals\/.+/);
  await page.getByRole("spinbutton", { name: "Saved so far" }).fill("800");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL("**/money");
  await expect(goal).toBeVisible();
  await expect(page.getByText("25%, $600 to go")).toHaveCount(0);
  await goal.click();
  await page.waitForURL(/\/money\/goals\/.+/);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("**/money");
  await expect(goal).toHaveCount(0);
});

test("a transfer moves both accounts, and the goal that follows one of them", async () => {
  const link = (name: RegExp) => page.getByRole("link", { name });
  try {
    await page.goto("/money/accounts/new");
    await page.getByLabel("Name").fill("Rainy day");
    await page.getByLabel("Balance today").fill("500");
    await page.getByRole("button", { name: "Add account" }).click();
    await page.waitForURL("**/money");

    await page.goto("/money/goals/new");
    await page.getByLabel("Name").fill("Piano");
    await page.getByRole("spinbutton", { name: "How much" }).fill("2000");
    await page.getByRole("radio", { name: "Rainy day" }).check();
    await expect(page.getByRole("spinbutton", { name: "Saved so far" })).toHaveCount(0);
    await page.getByRole("button", { name: "Add goal" }).click();
    await page.waitForURL("**/money");
    await expect(link(/^Piano/)).toContainText("25%, $1,500 to go");
    await expect(link(/^Piano/)).toContainText("Follows Rainy day");

    // The bank names an account the app doesn't know yet: it asks once.
    const own = (id: string, amount: string) => ({
      ...mail(id, `Your Funds Transfer to own account dated ${today()} has been completed.\nDate & Time: ${today()}10:3${id.slice(-1)}(SGT)\nAmount: SGD ${amount}\nFrom: Everyday Account A/C ending 1234\nTo: Rainy Day Account (A/C ending 7070)`),
    });
    expect((await post(own("own-1", "100.00"))).ok()).toBe(true);
    await page.goto("/money/transactions?review=1");
    const asked = page.getByRole("region", { name: "Which account did it go to?" });
    await expect(asked).toContainText("the other ends in 7070");
    await asked.getByRole("combobox").click();
    await page.getByRole("option", { name: "Rainy day" }).click();
    await expect(asked).toHaveCount(0);

    // The next one needs nobody.
    expect((await post(own("own-2", "200.00"))).ok()).toBe(true);
    await page.goto("/money");
    await expect(link(/^Piano/)).toContainText("40%, $1,200 to go");
    await page.goto("/money/transactions?q=Rainy");
    await expect(page.getByText("DBS card to Rainy day").first()).toBeVisible();

    // By hand, and it wasn't one after all.
    await page.goto("/money/transactions/new");
    await page.getByRole("radio", { name: "Transfer" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("300");
    const pick = async (label: string, option: string) => {
      await page.getByRole("combobox", { name: label, exact: true }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
    };
    await pick("From", "DBS card");
    await pick("To", "Rainy day");
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForURL(/\/money\/transactions(\?|$)/);
    await page.goto("/money");
    await expect(link(/^Piano/)).toContainText("55%, $900 to go");
    await page.goto("/money/transactions?q=To Rainy day");
    await link(/^To Rainy day/).first().click();
    await expect(page.getByText(/^Moved to Rainy day on/).last()).toBeVisible();
    await page.getByRole("button", { name: "Not a transfer" }).last().click();
    await expect(page.getByText("No longer a transfer")).toBeVisible();
    await page.goto("/money");
    await expect(link(/^Piano/)).toContainText("40%, $1,200 to go");
  } finally {
    const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1 });
    await sql`delete from app.transactions where merchant ilike '%Rainy day%'`;
    await sql`delete from app.accounts where name = 'Rainy day'`;
    await sql`delete from app.savings_goals where name = 'Piano'`;
    await sql.end();
  }
});

test("what comes back every month is found, with its price rise", async () => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1 });
  const ago = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  try {
    const [card] = await sql`select a.id, a.user_id from app.accounts a join app.profiles p on p.id = a.user_id where a.name = 'DBS card' and p.sample_of is null`;
    await sql`insert into app.transactions ${sql(
      [[95, 12], [65, 12], [35, 12], [5, 14]].map(([n, amount]) => ({ user_id: card.user_id, account_id: card.id, day: ago(n), amount: -amount, merchant: "Film Club", description: "FILM CLUB", source: "manual" })),
    )}`;
    await page.goto("/money/insights");
    const bills = page.locator("section").filter({ has: page.getByRole("heading", { name: "Regular bills" }) }).last();
    await expect(bills).toContainText("About $14 a month");
    await expect(bills.getByRole("link", { name: /^Film Club/ })).toContainText(/Monthly, due \d+ \w+ · up from \$12\.00/);
    await bills.getByRole("link", { name: /^Film Club/ }).click();
    await page.waitForURL(/transactions\?q=Film/);
    await expect(page.getByRole("link", { name: /^Film Club/ })).toHaveCount(4);
  } finally {
    await sql`delete from app.transactions where merchant = 'Film Club'`;
    await sql.end();
  }
});

test("a budget starts from the past months, and one month can have more", async () => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1 });
  try {
    await page.goto("/money/budgets");
    await page.getByLabel("Name", { exact: true }).fill("Climbing");
    await page.getByRole("button", { name: "Add category" }).click();
    const name = page.getByRole("button", { name: /^Climbing/ });
    await expect(name).toBeVisible();
    const [card] = await sql`select a.id, a.user_id from app.accounts a join app.profiles p on p.id = a.user_id where a.name = 'DBS card' and p.sample_of is null`;
    const [climbing] = await sql`select id from app.categories where user_id = ${card.user_id} and name = 'Climbing'`;
    const [y, m] = now.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" }).split("-").map(Number);
    const past = (n: number) => new Date(Date.UTC(y, m - 1 - n, 3)).toISOString().slice(0, 10);
    await sql`insert into app.transactions ${sql(
      [[3, 82], [2, 300], [1, 83.5]].map(([n, amount]) => ({ user_id: card.user_id, account_id: card.id, day: past(n), amount: -amount, merchant: "Boulder Barn", description: "BOULDER BARN", source: "manual", category_id: climbing.id })),
    )}`;
    await page.reload();
    await page.getByRole("button", { name: "Set Climbing to $85 a month" }).click();
    await expect(page.getByText("Budget set")).toBeVisible();

    // Three quick taps are saved as one, for this month only.
    const more = page.getByRole("button", { name: "More for Climbing" });
    const box = page.getByRole("group", { name: /^Climbing in / });
    const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
    for (let i = 0; i < 3; i++) await more.click();
    await expect(box).toContainText("+$15");
    await saved;
    await page.reload();
    await expect(box).toContainText("$100");
    await page.getByRole("main").getByRole("radio").nth(1).click();
    await expect(box).toContainText("$85");
    await expect(box).not.toContainText("+");

    // An exact amount, saved even when the page is left right after.
    await name.click();
    await expect(page.getByText("You usually spend $84 a month.")).toBeVisible();
    await page.getByLabel(/^[A-Z][a-z]+ only/).fill("61");
    await page.keyboard.press("Tab");
    await expect(box).toContainText("−$24");
    await page.getByRole("link", { name: "Money", exact: true }).first().click();
    await page.waitForURL(/\/money$/);
    await expect.poll(async () => (await sql`select amount::float8 from app.budget_changes where category_id = ${climbing.id} order by month`).map((r) => r.amount)).toEqual([15, -24]);
  } finally {
    await sql`delete from app.transactions where merchant = 'Boulder Barn'`;
    await sql`delete from app.categories where name = 'Climbing'`;
    await sql.end();
  }
});

test("Savings finds a better month, and one tap sets it as the budget", async () => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, { max: 1 });
  try {
    const [card] = await sql`select a.id, a.user_id from app.accounts a join app.profiles p on p.id = a.user_id where a.name = 'DBS card' and p.sample_of is null`;
    const [snacks] = await sql`insert into app.categories (user_id, name, kind, monthly_limit) values (${card.user_id}, 'Snacks', 'expense', 90) returning id`;
    const [y, m] = now.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" }).split("-").map(Number);
    // Not the same day each month: that would make it a regular bill, with nothing to choose.
    const past = (n: number, day: number) => new Date(Date.UTC(y, m - 1 - n, day)).toISOString().slice(0, 10);
    await sql`insert into app.transactions ${sql(
      [[4, 3, 200], [3, 24, 120], [2, 9, 200], [1, 27, 200]].map(([n, day, amount]) => ({ user_id: card.user_id, account_id: card.id, day: past(n, day), amount: -amount, merchant: "Crisp Corner", description: "CRISP CORNER", source: "manual", category_id: snacks.id })),
    )}`;
    const limit = async () => (await sql`select monthly_limit::float8 as n from app.categories where id = ${snacks.id}`)[0].n;

    await page.goto("/money/budgets");
    const menu = page.getByRole("radiogroup", { name: "Money sections" });
    await menu.getByRole("radio", { name: "Budgets" }).click();
    await page.getByRole("menuitem", { name: "Savings" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Savings" })).toBeVisible();
    // Its budget is lower than that already.
    await expect(page.getByText(/Already in your budgets:.*Snacks at \$90/)).toBeVisible();

    await sql`update app.categories set monthly_limit = 250 where id = ${snacks.id}`;
    await page.reload();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "Save on Snacks" }) });
    await expect(row).toContainText("$200 down to $120");
    if (!(await row.getByText("Crisp Corner").isVisible())) await row.getByRole("button", { name: /^Snacks/ }).click();
    await expect(row).toContainText(/A usual month is \$200\. You've done it for \$120, in [A-Z]/);
    for (const box of await page.getByRole("checkbox", { name: /^Save on (?!Snacks)/ }).all()) await box.uncheck();
    await page.getByRole("button", { name: "Set this budget" }).click();
    await expect(page.getByText(/Already in your budgets:.*Snacks at \$120/)).toBeVisible();
    expect(await limit()).toBe(120);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(row).toContainText("$200 down to $120");
    expect(await limit()).toBe(250);
  } finally {
    await sql`delete from app.transactions where merchant = 'Crisp Corner'`;
    await sql`delete from app.categories where name = 'Snacks'`;
    await sql.end();
  }
});

test("a closed account stops counting, can be found again, and isn't added twice", async () => {
  const worth = async () => {
    const show = page.getByRole("button", { name: "Show net worth and balances" });
    if (await show.isVisible()) await show.click();
    const today = page.getByRole("table", { name: "Net worth" }).getByRole("row").last().getByRole("cell").last();
    return Number((await today.textContent())!.replace(/[$,]/g, "").replace("−", "-"));
  };
  const add = async () => {
    await page.goto("/money/accounts/new");
    await page.getByLabel("Name").fill("Old Savings");
    await page.getByLabel("Balance today").fill("7000");
    await page.keyboard.press("Tab");
  };
  await page.goto("/money");
  await expect.poll(worth).not.toBeNaN();
  const before = await worth();
  await add();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL(/\/money$/);
  await expect.poll(worth).toBe(before + 7000);

  await add();
  await expect(page.getByText("You already have Old Savings")).toBeVisible();
  await page.getByRole("link", { name: "Open it" }).click();
  await page.getByRole("button", { name: "Close account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close account" }).click();
  await page.waitForURL(/\/money$/);
  await expect.poll(worth).toBe(before);

  await page.getByRole("button", { name: "Closed accounts (1)" }).click();
  await page.getByRole("link", { name: "Old Savings" }).click();
  await expect(page.getByText(/^Closed on .*Not in your net worth/)).toBeVisible();

  await add();
  await expect(page.getByText("You closed Old Savings before")).toBeVisible();
  await page.getByRole("button", { name: "Reopen it" }).click();
  await page.waitForURL(/\/money$/);
  await expect.poll(worth).toBe(before + 7000);

  await page.getByRole("link", { name: /Old Savings/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.waitForURL(/\/money$/);
  await expect.poll(worth).toBe(before);
});

test("no screen here started with an error", () => expect(errors).toEqual([]));
