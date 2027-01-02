// Resets the e2e users in the test database: one feed, article, note and due
// flashcard. Only ever runs against a database on this machine.
import postgres from "postgres";
import { ARTICLE, CARD, FORWARD_TOKEN, LOOK_USER, MONEY_USER, NEWCOMERS, NOTE, SPARE_CARD, TABS_USER, READER, TAG, UPLOAD_USER, USER } from "./fixtures.mjs";

/** The stand-in for every website. */
/** The app only reads public addresses, so this name is made up; redirect-apis.mjs sends it to the mock backend. */
const SITE = "https://harbour-news.test";

export async function seed(url) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error(`Refusing to seed ${host}: e2e tests only write to a local database.`);
  }
  const sql = postgres(url, { max: 1, connection: { search_path: "app,public" } });
  const u = USER.id;
  try {
    await sql.begin(async (tx) => {
      await tx`delete from people`;
      await tx`delete from profiles where id = ${u}`;
      await tx`insert into profiles (id, email, display_name, timezone) values (${u}, ${USER.email}, 'Ada', 'UTC')`;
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
      await tx`insert into tags (id, user_id, name, slug) values (${TAG.id}, ${u}, ${TAG.name}, 'tides')`;
      await tx`insert into item_tags (tag_id, item_kind, item_id, user_id)
               values (${TAG.id}, 'directory_item', ${NOTE.id}, ${u})`;
      // Read 25 minutes today: hours a skill linked to the tag should pick up.
      await tx`insert into reading_sessions (user_id, item_kind, item_id, day, active_seconds, title)
               values (${u}, 'directory_item', ${NOTE.id}, (now() at time zone 'UTC')::date, 1500, ${NOTE.title})`;

      // Who the points compare them with. Setting up adds to the same row.
      await tx`insert into home_settings (user_id, birth_year, sex) values (${u}, 1990, 'male')`;

      // Money starts empty; only the forwarding address is known in advance.
      const m = MONEY_USER.id;
      await tx`delete from profiles where id = ${m}`;
      await tx`insert into profiles (id, email, display_name, timezone) values (${m}, ${MONEY_USER.email}, 'Bo', 'UTC')`;
      await tx`insert into user_settings (user_id, settings)
               values (${m}, ${tx.json({ onboardingDone: true, lastSeenChangelog: "9999" })})`;
      await tx`insert into home_settings (user_id, set_up_at) values (${m}, now())`;
      await tx`insert into inbound_addresses (user_id, token) values (${m}, ${FORWARD_TOKEN})`;

      await tx`delete from profiles where id in ${tx(NEWCOMERS.map((n) => n.id))}`;

      for (const [who, name] of [[UPLOAD_USER, "Cy"], [LOOK_USER, "Di"], [TABS_USER, "Ed"], [READER, "Fi"]]) {
        await tx`delete from profiles where id = ${who.id}`;
        await tx`insert into profiles (id, email, display_name, timezone) values (${who.id}, ${who.email}, ${name}, 'UTC')`;
        await tx`insert into user_settings (user_id, settings)
                 values (${who.id}, ${tx.json({ onboardingDone: true, lastSeenChangelog: "9999" })})`;
        await tx`insert into home_settings (user_id, set_up_at) values (${who.id}, now())`;
      }
      await tx`update home_settings set birth_year = 1990, sex = 'female' where user_id in (${UPLOAD_USER.id}, ${READER.id})`;
      // One feed that has moved on its own site, and one that was only busy.
      await tx`insert into feeds (user_id, title, url, site_url, last_error) values
               (${UPLOAD_USER.id}, 'Harbour News', ${`${SITE}/old-feed`}, ${`${SITE}/news`}, 'Status code 404'),
               (${UPLOAD_USER.id}, 'Busy Site', ${`${SITE}/busy`}, null, 'Status code 429')`;
      // Both ran the same story, in their own words.
      await tx`insert into articles (user_id, feed_id, guid, title, url, publish_date)
               select user_id, id, 'tram', case title when 'Busy Site' then 'Council approves the new tram line | Busy Site' else 'Council approves new tram line' end,
                      url || '/tram', now() - case title when 'Busy Site' then interval '2 hours' else interval '1 hour' end
               from feeds where user_id = ${UPLOAD_USER.id}`;
    });
  } finally {
    await sql.end();
  }
}
