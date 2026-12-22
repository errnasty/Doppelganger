// Resets the e2e user in the test database: one feed, article, note and due
// flashcard. Only ever runs against a database on this machine.
import postgres from "postgres";
import { ARTICLE, CARD, FORWARD_TOKEN, NOTE, SPARE_CARD, USER } from "./fixtures.mjs";

export async function seed(url) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error(`Refusing to seed ${host}: e2e tests only write to a local database.`);
  }
  const sql = postgres(url, { max: 1, connection: { search_path: "app,public" } });
  const u = USER.id;
  try {
    await sql.begin(async (tx) => {
      await tx`delete from profiles where id = ${u}`;
      await tx`insert into profiles (id, email, display_name) values (${u}, ${USER.email}, 'Ada')`;
      await tx`insert into user_settings (user_id, settings)
               values (${u}, ${tx.json({ onboardingDone: true, lastSeenChangelog: "9999" })})`;
      const [feed] = await tx`insert into feeds (user_id, title, url)
                              values (${u}, 'Ocean Weekly', 'https://example.com/feed') returning id`;
      const text = "Tide tables combine the pull of the moon and the sun. ".repeat(60);
      await tx`insert into articles (id, user_id, feed_id, guid, title, url, excerpt, full_text, publish_date)
               values (${ARTICLE.id}, ${u}, ${feed.id}, 'e2e-1', ${ARTICLE.title},
                       'https://example.com/tides', 'Moon, sun and shoreline.', ${`<p>${text}</p>`}, now())`;
      // Never opened by a test, so Today always has something unread to brief on.
      await tx`insert into articles (user_id, feed_id, guid, title, url, excerpt, publish_date)
               values (${u}, ${feed.id}, 'e2e-2', 'A new tide gauge', 'https://example.com/gauge',
                       'It measures the harbour every minute.', now())`;
      await tx`insert into directory_items (id, user_id, kind, title, content)
               values (${NOTE.id}, ${u}, 'user_note', ${NOTE.title},
                       ${"## Spring tides\n\nThe **sun and moon** line up."})`;
      await tx`insert into directory_flashcards (id, user_id, item_id, question, answer, due_date)
               values (${CARD.id}, ${u}, ${NOTE.id}, ${CARD.question}, ${CARD.answer}, now() - interval '1 day')`;
      await tx`insert into directory_flashcards (user_id, item_id, question, answer, due_date)
               values (${u}, ${NOTE.id}, ${SPARE_CARD.question}, ${SPARE_CARD.answer}, now() - interval '1 hour')`;
      // Money starts empty; only the forwarding address is known in advance.
      await tx`insert into inbound_addresses (user_id, token) values (${u}, ${FORWARD_TOKEN})`;
    });
  } finally {
    await sql.end();
  }
}
