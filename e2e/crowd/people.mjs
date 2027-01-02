// Twelve people who use the app at the same moment (crowd.spec.ts and load.mjs).
// Everything each of them has carries their own mark, so a mark that turns up in
// someone else's answer proves it was given to the wrong person.
import postgres from "postgres";

const two = (n) => String(n).padStart(2, "0");
const id = (kind, n) => `c0de${kind}-0000-4000-8000-0000000000${two(n)}`;

export const CROWD = Array.from({ length: 12 }, (_, n) => ({
  n,
  id: id("0000", n),
  email: `crowd${two(n)}@example.com`,
  mark: `mk${two(n)}xq`,
  note: id("0001", n),
  card: id("0002", n),
  article: id("0003", n),
  account: id("0004", n),
  thread: id("0005", n),
  answer: id("0006", n),
  skill: id("0007", n),
  last4: `70${two(n)}`,
  forwardTo: `crowd${two(n)}token`,
}));

/** Marks in a text that aren't this person's. */
export const foreignMarks = (text, mark) => [...new Set(text.match(/mk\d\dxq/g) ?? [])].filter((m) => m !== mark);

function open(url) {
  const { hostname } = new URL(url);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) throw new Error(`Refusing to touch ${hostname}: the crowd only lives in a local database.`);
  return postgres(url, { max: 1, connection: { search_path: "app,public" } });
}

/** Takes everything of theirs out again. */
export async function removeCrowd(url) {
  const sql = open(url);
  try {
    await sql`delete from profiles where id in ${sql(CROWD.map((p) => p.id))}`;
    await sql`delete from problems where user_id in ${sql(CROWD.map((p) => p.id))}`;
    const [{ left }] = await sql`select count(*)::int as left from profiles where email like 'crowd%@example.com'`;
    if (left) throw new Error(`${left} of the crowd are still there`);
  } finally {
    await sql.end();
  }
}

export async function seedCrowd(url) {
  await removeCrowd(url);
  const sql = open(url);
  try {
    await sql.begin(async (tx) => {
      for (const p of CROWD) {
        const u = p.id;
        await tx`insert into profiles (id, email, display_name, timezone) values (${u}, ${p.email}, ${`Person ${p.mark}`}, 'UTC')`;
        await tx`insert into user_settings (user_id, settings) values (${u}, ${tx.json({ onboardingDone: true, lastSeenChangelog: "9999" })})`;
        await tx`insert into home_settings (user_id, set_up_at, show_amounts) values (${u}, now(), true)`;
        await tx`insert into mastery_skills (id, user_id, name) values (${p.skill}, ${u}, ${`Piano ${p.mark}`})`;
        const [feed] = await tx`insert into feeds (user_id, title, url, last_fetched_at) values (${u}, ${`Feed ${p.mark}`}, 'https://example.com/feed', now()) returning id`;
        await tx`insert into articles (id, user_id, feed_id, guid, title, url, excerpt, full_text, publish_date)
                 values (${p.article}, ${u}, ${feed.id}, 'a-0', ${`Article ${p.mark}`}, 'https://example.com/a-0', ${`About ${p.mark}`}, ${`<p>${`The harbour of ${p.mark}. `.repeat(40)}</p>`}, now())`;
        await tx`insert into articles (user_id, feed_id, guid, title, url, excerpt, publish_date)
                 select ${u}, ${feed.id}, 'a-' || g, 'Article ' || g || ${` ${p.mark}`}, 'https://example.com/a-' || g, ${p.mark}, now() - g * interval '1 hour' from generate_series(1, 40) g`;
        await tx`insert into directory_items (id, user_id, kind, title, content) values (${p.note}, ${u}, 'user_note', ${`Note ${p.mark}`}, ${`The start of ${p.mark}.`})`;
        await tx`insert into directory_items (user_id, kind, title, content)
                 select ${u}, 'user_note', 'Note ' || g || ${` ${p.mark}`}, 'Tides and ' || ${p.mark} from generate_series(1, 30) g`;
        await tx`insert into directory_flashcards (id, user_id, item_id, question, answer, due_date)
                 values (${p.card}, ${u}, ${p.note}, ${`Question ${p.mark}?`}, ${`Answer ${p.mark}`}, now() - interval '2 days')`;
        await tx`insert into directory_flashcards (user_id, item_id, question, answer, due_date)
                 select ${u}, ${p.note}, 'Question ' || g || ${` ${p.mark}?`}, ${`Answer ${p.mark}`}, now() - interval '1 day' from generate_series(1, 20) g`;
        await tx`insert into accounts (id, user_id, name, kind, currency, last4, created_at) values (${p.account}, ${u}, ${`Account ${p.mark}`}, 'cash', 'SGD', ${[p.last4]}, now() - interval '60 days')`;
        await tx`insert into account_balances (user_id, account_id, day, balance, set_at) values (${u}, ${p.account}, current_date - 60, 1000, now() - interval '60 days')`;
        await tx`insert into categories (user_id, name, kind, monthly_limit) values (${u}, ${`Food ${p.mark}`}, 'expense', 400)`;
        await tx`insert into transactions (user_id, account_id, day, amount, description, merchant, source, needs_review)
                 select ${u}, ${p.account}, current_date - g, -g, ${`Shop ${p.mark}`}, ${`Shop ${p.mark}`}, 'manual', false from generate_series(1, 30) g`;
        await tx`insert into inbound_addresses (user_id, token) values (${u}, ${p.forwardTo})`;
        await tx`insert into ask_threads (id, user_id, title) values (${p.thread}, ${u}, ${`Chat ${p.mark}`})`;
        await tx`insert into ask_memory (user_id, fact) values (${u}, ${`Is called ${p.mark}.`})`;
        await tx`insert into ask_messages (id, thread_id, user_id, role, content) values (${p.answer}, ${p.thread}, ${u}, 'assistant', ${`An answer for ${p.mark}.`})`;
      }
    });
  } finally {
    await sql.end();
  }
}
