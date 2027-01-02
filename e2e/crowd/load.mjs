// Many people at once against a running build, without browsers:
//
//   npm run build:e2e
//   CROWD_DATABASE_URL=postgresql://postgres@localhost:5432/test node e2e/crowd/load.mjs [--app <folder of the build>] [--out report.json] [--seconds 8]
//
// Starts the app and its stand-in services, seeds twelve people, and then checks
// what may be cached, loads it with more and more visitors, does the same thing
// several times at once, and sends what nobody should. Takes everything out again.
// Ends with 1 if anyone saw or changed something that isn't theirs, if anything
// was done twice, or if the app answered with a fault of its own.
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import postgres from "postgres";
import { appEnv } from "../app-env.mjs";
import { INBOUND_EMAIL_SECRET, MOCK_PORT } from "../fixtures.mjs";
import { CROWD, removeCrowd, seedCrowd } from "./people.mjs";
import { actionsOf, Visitor } from "./visitor.mjs";

const { values: given } = parseArgs({ options: { app: { type: "string", default: process.cwd() }, out: { type: "string" }, seconds: { type: "string", default: "8" }, port: { type: "string", default: "3133" } } });
const DB = process.env.CROWD_DATABASE_URL;
if (!DB) throw new Error("Set CROWD_DATABASE_URL to a local test database.");
const APP = `http://localhost:${given.port}`;
const SECONDS = Number(given.seconds);
const today = (ago = 0) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const times = (n, work) => Promise.all(Array.from({ length: n }, (_, i) => work(i)));

const sql = postgres(DB, { max: 2, connection: { search_path: "app,public" } });
const running = [];
const appLog = [];
function start(command, args, options) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], ...options });
  for (const out of [child.stdout, child.stderr]) out.on("data", (d) => appLog.push(String(d)));
  running.push(child);
  return child;
}
async function until(url) {
  for (let i = 0; i < 120; i++) {
    if ((await fetch(url).catch(() => null))?.ok) return;
    await wait(250);
  }
  throw new Error(`${url} never answered: ${appLog.join("").slice(-800)}`);
}

// ------------------------------------------------------------- measuring

const quantile = (sorted, q) => (sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]) : null);
function summary(entries) {
  const ms = entries.map((e) => e.ms).sort((a, b) => a - b);
  const statuses = {};
  for (const e of entries) statuses[e.error ?? e.status] = (statuses[e.error ?? e.status] ?? 0) + 1;
  return { requests: entries.length, failed: entries.filter((e) => !e.ok).length, statuses, p50: quantile(ms, 0.5), p95: quantile(ms, 0.95), p99: quantile(ms, 0.99), max: quantile(ms, 1) };
}

/** Looks at the app's connections ten times a second while `work` runs. */
async function watched(work) {
  const most = { connections: 0, active: 0, waitingOnLock: 0, idleInTransaction: 0, oldestTransactionMs: 0 };
  let on = true;
  const looking = (async () => {
    while (on) {
      const [now] = await sql`
        select count(*)::int as connections,
          count(*) filter (where state = 'active')::int as active,
          count(*) filter (where wait_event_type = 'Lock')::int as "waitingOnLock",
          count(*) filter (where state like 'idle in transaction%')::int as "idleInTransaction",
          coalesce(max(extract(epoch from now() - xact_start) * 1000), 0)::int as "oldestTransactionMs"
        from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and query not like '%pg_stat_activity%'`;
      for (const key of Object.keys(most)) most[key] = Math.max(most[key], now[key]);
      await wait(100);
    }
  })();
  const counts = async () => (await sql`select deadlocks::int, xact_rollback::int as rollbacks from pg_stat_database where datname = current_database()`)[0];
  const before = await counts();
  const result = await work();
  on = false;
  await looking;
  await wait(1100); // Postgres counts these about once a second.
  const after = await counts();
  return { result, database: { ...most, deadlocks: after.deadlocks - before.deadlocks, rollbacks: after.rollbacks - before.rollbacks } };
}

// -------------------------------------------------------------- what people do

const PAGES = ["/home", "/body", "/study", "/directory", "/feeds", "/money", "/money/transactions", "/money/budgets", "/ask", "/today", "/settings", "/home/check-in", "/tasks"];
const reads = (v) => {
  const p = v.person;
  return pick([
    ...PAGES.map((path) => () => v.ask(path)),
    () => v.ask("/api/sidebar"),
    () => v.ask("/api/sidebar"),
    () => v.ask(`/api/articles/${p.article}`, { name: "/api/articles/[id]" }),
    () => v.ask(`/api/directory/${p.note}`, { name: "/api/directory/[id]" }),
    () => v.ask(`/api/ask/threads?id=${p.thread}`, { name: "/api/ask/threads" }),
    () => v.ask("/api/export/memory"),
  ])();
};
const offer = (v, offer) => v.send("/api/ask/apply", { messageId: v.person.answer, offer }, { name: "/api/ask/apply" });
const writes = (v) => {
  const p = v.person;
  return pick([
    () => v.act("updateNoteAction", { id: p.note, title: `Note ${p.mark}`, content: `Written ${Date.now()} by ${p.mark}` }),
    () => v.act("confirmDay", today(1), [{ skillId: p.skill, minutes: 10 + Math.floor(Math.random() * 50) }]),
    () => v.act("saveTransaction", {}, { accountId: p.account, day: today(), amount: -Math.ceil(Math.random() * 90_000) / 100, merchant: `Shop ${p.mark}`, categoryId: null, note: null }, false),
    () => v.act("gradeCardAction", { id: p.card, quality: 4, reviewId: randomUUID() }),
    () => v.act("createNoteAction", { title: `Quick ${p.mark}`, content: p.mark }),
    () => v.send("/api/preferences", { version: 2, updatedAt: Date.now(), preferences: {} }, { name: "/api/preferences", method: "PUT" }),
    () => v.send("/api/reading", { entries: [{ kind: "article", id: p.article, day: today(), seconds: 5 }] }, { name: "/api/reading", expect: (s) => s < 500 }),
    () => offer(v, { id: randomUUID(), action: "card", question: `Asked by ${p.mark}?`, answer: p.mark }),
    () => mail(v, `load-${randomUUID()}`, (Math.random() * 90 + 1).toFixed(2)),
  ])();
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function mail(v, id, amount, clock = `${String(new Date().getUTCHours()).padStart(2, "0")}:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}`) {
  const now = new Date();
  return v.send(
    "/api/inbound/email",
    {
      envelope: { to: `hook+${v.person.forwardTo}@example.com`, from: "someone@gmail.com" },
      headers: { from: "DBS <ibanking.alert@dbs.com>", subject: "Transaction Alerts", message_id: `<${id}@dbs>`, date: now.toUTCString() },
      plain: `Date & Time: ${now.getUTCDate()} ${MONTHS[now.getUTCMonth()]} ${clock} (SGT)\nAmount: SGD${amount}\nFrom: DBS/POSB card ending ${v.person.last4}\nTo: STALL ${v.person.mark}`,
    },
    { name: "/api/inbound/email", headers: { authorization: `Basic ${Buffer.from(`money:${INBOUND_EMAIL_SECRET}`).toString("base64")}` } },
  );
}

// --------------------------------------------------------------------- parts

/** Each thing once, however often it was seen. */
const wrong = { said: new Map(), push(what) { this.said.set(what, (this.said.get(what) ?? 0) + 1); } };
const check = (name, found, expected) => {
  const ok = JSON.stringify(found) === JSON.stringify(expected);
  if (!ok) wrong.push(name);
  console.log(`  ${ok ? "ok   " : "WRONG"} ${name}${ok ? "" : `: found ${JSON.stringify(found)}, expected ${JSON.stringify(expected)}`}`);
  return { name, found, expected, ok };
};

const ROUTES = [
  "/", "/login", "/signup", "/guide", "/forgot-password", "/reset-password",
  ...PAGES, "/body/activities", "/body/gym", "/body/plan", "/body/trends", "/home/week", "/home/year", "/home/rank", "/money/insights", "/money/investments", "/money/rules", "/search", "/settings/problems", "/settings/connections", "/tags",
  "/api/sidebar", "/api/export/data", "/api/export/stream", "/api/export/flashcards", "/api/export/memory", "/api/export/transactions", "/api/related", "/api/gaps", "/api/curriculum", "/api/connections", "/api/study/calendar", "/api/body/garmin", "/api/body/awake", "/api/health",
];
/** Anything a cache shared by several people could keep. */
const shared = (cache) => !cache || (!/private|no-store/.test(cache) && /s-maxage=[1-9]|public|max-age=[1-9]/.test(cache)) || !/private|no-store|no-cache|max-age|s-maxage/.test(cache);

async function audit(actions) {
  const own = ROUTES.concat([`/api/articles/${CROWD[0].article}`, `/api/directory/${CROWD[0].note}`, `/api/ask/threads?id=${CROWD[0].thread}`]);
  const table = [];
  for (const path of own) {
    const visitor = await new Visitor(APP, CROWD[0], { actions }).signIn();
    const nobody = await new Visitor(APP, null).ask(path);
    const mine = await visitor.ask(path);
    // A session that has to be renewed on the way: the answer carries the new one.
    const stale = await (await new Visitor(APP, CROWD[0], { actions }).signIn({ seconds: 1 })).ask(path);
    const open = ["/", "/login", "/signup", "/guide", "/forgot-password", "/reset-password", "/api/health"].includes(path);
    const problems = [
      !open && nobody.status === 200 && "open to anyone",
      !open && shared(mine.cache) && "may be kept by a shared cache",
      stale.setsSession && shared(stale.cache) && "hands out a session in an answer a shared cache may keep",
      mine.foreign.length > 0 && "has someone else's mark",
      mine.status >= 500 && "fault",
    ].filter(Boolean);
    table.push({ path: path.replace(/[0-9a-f-]{36}/, "[id]"), signedOut: nobody.status, signedIn: mine.status, cache: mine.cache, cacheWhenRenewed: stale.cache, renews: stale.setsSession, problems });
    if (problems.length) wrong.push(`${path}: ${problems.join(", ")}`);
  }
  // Someone's own browser may keep the sidebar, and only asks whether it changed.
  const visitor = await new Visitor(APP, CROWD[0], { actions }).signIn();
  const first = await visitor.ask("/api/sidebar");
  const again = await visitor.ask("/api/sidebar", { headers: { "if-none-match": first.etag } });
  check("the sidebar is sent once, and again only when it changed", [first.cache, again.status], ["private, no-cache", 304]);
  return table;
}

async function load(actions, { visitors, writing, label }) {
  const log = [];
  const all = await times(visitors, (i) => new Visitor(APP, CROWD[i % CROWD.length], { log, actions }).signIn());
  const { database } = await watched(async () => {
    const end = Date.now() + SECONDS * 1000;
    await Promise.all(all.map(async (v) => {
      while (Date.now() < end) await (Math.random() < writing ? writes(v) : reads(v));
    }));
  });
  const all_ = summary(log);
  const slowest = Object.entries(Object.groupBy(log, (e) => e.name)).map(([name, e]) => ({ name, ...summary(e) })).sort((a, b) => b.p95 - a.p95);
  const failures = Object.entries(Object.groupBy(log.filter((e) => !e.ok), (e) => `${e.name} ${e.error ?? e.status}`)).map(([name, e]) => [name, e.length]);
  const foreign = log.filter((e) => e.foreign.length);
  for (const e of foreign) wrong.push(`${e.name} gave ${e.person} something of ${e.foreign}`);
  console.log(`  ${label} ${String(visitors).padStart(3)} visitors: ${String(Math.round(log.length / SECONDS)).padStart(4)}/s  p50 ${all_.p50} p95 ${all_.p95} p99 ${all_.p99} ms  failed ${all_.failed}  locks ${database.waitingOnLock}  deadlocks ${database.deadlocks}  db ${database.active}/${database.connections}`, failures.slice(0, 5));
  return { label, visitors, perSecond: Math.round(log.length / SECONDS), ...all_, database, failures, foreign: foreign.length, slowest: slowest.slice(0, 8) };
}

/** What becomes of everyone else while one service they don't use is slow. */
async function slowService(actions) {
  const log = [];
  const waiting = await times(6, (i) => new Visitor(APP, CROWD[i], { log: [], actions }).signIn());
  const others = await times(6, (i) => new Visitor(APP, CROWD[6 + i], { log, actions }).signIn());
  await Promise.all(waiting.map((v) => fetch(`http://localhost:${MOCK_PORT}/sleep`, { method: "POST", body: JSON.stringify({ id: v.person.id, ms: 8000 }) })));
  const { database } = await watched(async () => {
    const stuck = Promise.all(waiting.flatMap((v) => [v.ask("/home"), v.ask("/body"), v.ask("/body/trends"), v.ask("/home/week")]));
    const end = Date.now() + 6000;
    await Promise.all(others.map(async (v) => {
      while (Date.now() < end) await v.ask(pick(["/money", "/api/sidebar", "/directory"]));
    }));
    await stuck;
  });
  const said = summary(log);
  console.log(`  others while Body sleeps for six: p95 ${said.p95} ms, failed ${said.failed}`);
  return { ...said, database };
}

async function races(actions) {
  const done = [];
  const say = (...a) => done.push(check(...a));
  const everyone = await Promise.all(CROWD.map(async (p) => [await new Visitor(APP, p, { actions }).signIn(), await new Visitor(APP, p, { actions, device: "2" }).signIn()]));
  /** For every person at the same moment, and how each of them ends up. */
  const each = async (work, count) => {
    await Promise.all(everyone.map(([one, two]) => work(one, two)));
    return [...new Set((await Promise.all(CROWD.map(count))).map(Number))].sort((a, b) => a - b);
  };
  const n = async (query) => (await query)[0].n;

  const keep = async (make) => {
    const offers = new Map(CROWD.map((p) => [p.id, make(p)]));
    for (const p of CROWD) await sql`update ask_messages set offers = ${sql.json([].concat(offers.get(p.id)))} where id = ${p.answer}`;
    return offers;
  };
  let offers = await keep((p) => ({ id: randomUUID(), action: "note", title: `Tapped ${p.mark}`, content: p.mark }));
  say("one offer tapped four times at once, on two devices, makes one note",
    await each((a, b) => Promise.all([a, b, a, b].map((v) => offer(v, offers.get(v.person.id)))), (p) => n(sql`select count(*) as n from directory_items where user_id = ${p.id} and title = ${`Tapped ${p.mark}`}`)), [1]);
  offers = await keep((p) => [1, 2, 3, 4, 5, 6].map((i) => ({ id: randomUUID(), action: "task", text: `Task ${i} ${p.mark}`, due: null })));
  say("six tasks added at once are all there", await each((a, b) => Promise.all(offers.get(a.person.id).map((o, i) => offer(i % 2 ? a : b, o))), (p) => n(sql`select count(*) as n from directory_tasks where user_id = ${p.id}`)), [6]);
  say("and in one Tasks note", await each(async () => {}, (p) => n(sql`select count(*) as n from directory_items where user_id = ${p.id} and title = 'Tasks'`)), [1]);
  say("a library is sorted once at a time",
    await each((a, b) => Promise.all([a, b, a, b].map((v) => v.send("/api/jobs", { kind: "organize", scope: "unsorted" }, { name: "/api/jobs" }))), (p) => n(sql`select count(*) as n from ai_jobs where user_id = ${p.id} and kind = 'organize'`)), [1]);

  const at = "00:07";
  say("one bank alert delivered five times at once is one payment",
    await each((a) => times(5, () => mail(a, `same-${a.person.n}`, "12.34", at)), (p) => n(sql`select count(*) as n from transactions where user_id = ${p.id} and source = 'email' and amount = -12.34`)), [1]);
  say("one payment saved four times at once is there once",
    await each((a, b) => Promise.all([a, b, a, b].map((v) => v.act("saveTransaction", {}, { accountId: v.person.account, day: today(), amount: -77.77, merchant: `Twice ${v.person.mark}`, categoryId: null, note: null }, false))), (p) => n(sql`select count(*) as n from transactions where user_id = ${p.id} and amount = -77.77`)), [1]);
  const csv = ["Date,Description,Withdrawal (SGD),Deposit (SGD)", ...Array.from({ length: 20 }, (_, i) => `${today(40 + i).split("-").reverse().join("/")},STALL ${i},${i + 1}.11,`)].join("\n");
  say("one bank file added four times at once is there once",
    await each((a, b) => Promise.all([a, b, a, b].map((v) => v.act("importStatement", v.person.account, csv))), (p) => n(sql`select count(*) as n from transactions where user_id = ${p.id} and source = 'file'`)), [20]);

  say("steps skipped at once are all remembered",
    await each((a, b) => Promise.all(["import", "alerts", "broker"].map((s, i) => (i % 2 ? a : b).act("skipStep", s))), (p) => n(sql`select cardinality(skipped) as n from money_settings where user_id = ${p.id}`)), [3]);
  say("one review sent four times at once counts once",
    await each((a, b) => { const reviewId = randomUUID(); return Promise.all([a, b, a, b].map((v) => v.act("gradeCardAction", { id: v.person.card, quality: 4, reviewId }))); }, (p) => n(sql`select repetitions as n from directory_flashcards where id = ${p.card}`)), [1]);

  // Two devices, each with its own change to the settings, half a second apart or less.
  const look = (v, preferences, updatedAt) => v.send("/api/preferences", { version: 2, updatedAt, preferences }, { name: "/api/preferences", method: "PUT" });
  await each(async (a) => look(a, {}, Date.now() - 1000), () => 0);

  // A page opens with many requests at once, each holding a token that has just run out.
  const asked = [];
  for (const [v] of everyone) {
    const stale = await new Visitor(APP, v.person, { actions, log: asked }).signIn({ seconds: 1 });
    // Each answer is on its way before any other's cookies have arrived.
    await Promise.all(["/home", "/api/sidebar", "/money", "/study", "/api/export/memory", "/ask"].map((path) => stale.ask(path)));
    await stale.ask("/api/sidebar", { name: "after renewal" });
  }
  say("nobody is signed out when a session is renewed by six requests at once", asked.filter((e) => e.status !== 200).map((e) => `${e.name} ${e.status}`), []);

  // Everyone asks at once; the stand-in says which marks it was shown.
  const answers = await Promise.all(everyone.map(async ([a]) => ({ mark: a.person.mark, ...(await a.send("/api/ask", { question: `What do my notes about ${a.person.mark} say?`, history: [] }, { name: "/api/ask" })) })));
  say("questions asked at once are answered", answers.filter((a) => a.status !== 200).map((a) => a.status), []);
  say("and each answer was made from that person's things only", answers.filter((a) => !a.text.includes(`I was shown ${a.mark}.`)).map((a) => a.text.match(/I was shown [^.]*/)?.[0] ?? a.text.slice(0, 80)), []);
  return done;
}

async function hostile(actions) {
  const done = [];
  const say = (...a) => done.push(check(...a));
  const [ada, bob] = CROWD;
  const a = await new Visitor(APP, ada, { actions }).signIn();
  const nobody = new Visitor(APP, null, { actions });
  const statuses = async (...asked) => (await Promise.all(asked)).map((r) => r.status);

  say("someone else's article, note and chat can't be read", await statuses(a.ask(`/api/articles/${bob.article}`), a.ask(`/api/directory/${bob.note}`)), [404, 404]);
  const thread = await a.ask(`/api/ask/threads?id=${bob.thread}`);
  say("a chat of someone else's says nothing", thread.foreign, []);
  const before = await sql`select title, content from directory_items where id = ${bob.note}`;
  await a.act("updateNoteAction", { id: bob.note, title: "Taken", content: "Taken" });
  await a.act("deleteDirectoryItemAction", bob.note).catch(() => {});
  say("or changed", await sql`select title, content from directory_items where id = ${bob.note}`, before);
  await a.act("saveTransaction", {}, { accountId: bob.account, day: today(), amount: -5, merchant: "Taken", categoryId: null, note: null }, false);
  await a.act("saveTransaction", { transaction: (await sql`select id from transactions where user_id = ${bob.id} limit 1`)[0].id }, { accountId: ada.account, day: today(), amount: -5, merchant: "Taken", categoryId: null, note: null }, false);
  await a.act("importStatement", bob.account, `Date,Description,Withdrawal (SGD),Deposit (SGD)\n${today(1).split("-").reverse().join("/")},TAKEN,1.00,`);
  say("nor their money", (await sql`select count(*)::int as n from transactions where user_id = ${bob.id} and (merchant ilike 'taken' or description ilike 'taken')`)[0].n, 0);
  await a.act("createFlashcardAction", { question: "Whose note is this?", answer: "Someone's", itemId: bob.note });
  const due = await a.act("fetchDueCards");
  say("a card on someone else's note doesn't give its title away", due.foreign, []);

  const claims = JSON.parse(Buffer.from([...a.cookies.values()].join("").replace("base64-", ""), "base64url").toString());
  const [head, body, mark] = claims.access_token.split(".");
  const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url")), sub: bob.id, email: bob.email })).toString("base64url");
  const cookieOf = (access_token, more = {}) => `base64-${Buffer.from(JSON.stringify({ ...claims, access_token, refresh_token: "none", ...more })).toString("base64url")}`;
  const name = [...a.cookies.keys()][0].replace(/\.\d+$/, "");
  const forged = async (value, path = "/api/sidebar") => {
    const v = new Visitor(APP, ada, { actions });
    v.cookies.set(name, value);
    const r = await v.ask(path);
    return [r.status, r.foreign.length];
  };
  say("a token with another person's ID written into it is refused", await forged(cookieOf(`${head}.${other}.${mark}`)), [401, 0]);
  say("so is one without a signature", await forged(cookieOf(`${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${other}.`)), [401, 0]);
  const hs = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.${other}`;
  say("or signed with the public key", await forged(cookieOf(`${hs}.${createHmac("sha256", "e2e").update(hs).digest("base64url")}`)), [401, 0]);
  say("or that has run out and can't be renewed", await forged(cookieOf(claims.access_token, { expires_at: 1, refresh_token: "gone" })), [401, 0]);
  const spoof = { "x-sb-verified-user": `${Buffer.from(JSON.stringify({ id: bob.id, email: bob.email })).toString("base64url")}.made-up`, "x-user-id": bob.id, "x-forwarded-user": bob.email };
  say("headers that say who someone is count for nothing", [(await nobody.ask("/api/sidebar", { headers: spoof })).status, (await a.ask("/api/sidebar", { headers: spoof })).foreign], [401, []]);
  say("nor does a user ID in what is sent", (await a.send("/api/preferences", { version: 2, updatedAt: Date.now(), userId: bob.id, user_id: bob.id, preferences: { appearance: { palette: "ocean" } } }, { method: "PUT" })).status === 200 && (await sql`select settings->'preferences' as p from user_settings where user_id = ${bob.id}`)[0].p?.preferences?.appearance?.palette === "ocean", false);

  const big = "x".repeat(6_000_000);
  say("what is far too big is turned away (settings, reading, a question, a topic, an email)", (await statuses(
    a.send("/api/preferences", { big }, { method: "PUT" }),
    a.send("/api/reading", { big }),
    a.send("/api/ask", { question: big, history: [] }),
    a.send("/api/jobs", { kind: "curriculum", topic: big }),
    nobody.send("/api/inbound/email", { plain: big }, { headers: { authorization: `Bearer ${INBOUND_EMAIL_SECRET}` } }),
  )).map((s) => (s >= 400 && s < 500 ? "4xx" : s)), ["4xx", "4xx", "4xx", "4xx", "4xx"]);
  const unreadable = await Promise.all([
    ...["/api/preferences", "/api/reading", "/api/ask", "/api/jobs", "/api/ask/apply", "/api/gaps", "/api/curriculum", "/api/connections", "/api/problems"].map((path) => a.ask(path, { method: path === "/api/preferences" ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: "{\"half\":" })),
    a.ask("/api/articles/not-an-id"), a.ask("/api/directory/not-an-id"), a.ask("/api/jobs/not-an-id"), a.ask("/api/ask/threads?id=not-an-id"),
  ]);
  say("nor is what can't be read", unreadable.filter((r) => r.status >= 500).map((r) => `${r.name} ${r.status}`), []);
  say("jobs and deliveries want their key", await statuses(nobody.ask("/api/cron/messages"), nobody.ask("/api/cron/money"), nobody.ask("/api/cron/snapshot"), nobody.ask("/api/cron/sync-feeds"), nobody.send("/api/inbound/email", {}), nobody.send("/api/inbound/health", {})), [401, 401, 401, 401, 401, 401]);
  return done;
}

// ----------------------------------------------------------------- all of it

const report = { at: new Date().toISOString(), app: given.app };
try {
  await seedCrowd(DB);
  start("node", ["e2e/mock-backend.mjs"], { cwd: new URL("../..", import.meta.url).pathname });
  await until(`http://localhost:${MOCK_PORT}/health`);
  // The next binary itself, so that stopping it stops the app too.
  start("node", ["node_modules/next/dist/bin/next", "start", "--port", given.port], { cwd: given.app, env: { ...process.env, ...appEnv(DB) } });
  await until(`${APP}/login`);
  const actions = actionsOf(given.app);

  console.log("What may be kept, and by whom");
  report.audit = await audit(actions);
  for (const r of report.audit.filter((r) => r.problems.length)) console.log(`  WRONG ${r.path}: ${r.problems.join(", ")} (${r.cache ?? "no cache-control"} / renewed: ${r.cacheWhenRenewed ?? "no cache-control"})`);

  console.log("The same thing at the same moment, for everyone at once");
  const raced = await watched(() => races(actions));
  report.races = raced.result;
  report.racesDatabase = raced.database;
  console.log("  database:", JSON.stringify(raced.database));

  console.log("What nobody should send");
  report.hostile = await hostile(actions);

  console.log("More and more visitors");
  report.load = [];
  for (const [label, writing] of [["reading", 0.1], ["writing", 0.8]]) {
    for (const visitors of [1, 12, 24, 48]) report.load.push(await load(actions, { label, writing, visitors }));
  }
  report.slowService = await slowService(actions);
  report.problems = await sql`select code, place, left(message, 160) as message, count(*)::int as n from problems where user_id in ${sql(CROWD.map((p) => p.id))} group by 1, 2, 3 order by n desc limit 20`;
  const faults = report.load.flatMap((l) => l.failures);
  if (faults.length) wrong.push(`${faults.reduce((a, [, n]) => a + n, 0)} requests failed under load`);
} finally {
  for (const child of running) child.kill();
  report.wrong = [...wrong.said].map(([what, n]) => (n > 1 ? `${what} (${n} times)` : what));
  await sql.end();
  await removeCrowd(DB);
  if (given.out) {
    writeFileSync(given.out, JSON.stringify(report, null, 2));
    writeFileSync(`${given.out}.log`, appLog.join(""));
  }
}
console.log(report.wrong.length ? `\n${report.wrong.length} wrong:\n- ${report.wrong.join("\n- ")}` : "\nAll as it should be.");
process.exitCode = report.wrong.length ? 1 : 0;
