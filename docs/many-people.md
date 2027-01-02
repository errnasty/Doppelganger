# Many people at once

What can go wrong when several people, or one person on several devices, use the app at the same moment; how the app prevents it; and how to check.

## How things are kept right

| What | How | Where |
|---|---|---|
| Who someone is | Only from the session, checked in the proxy and passed on sealed. Nothing in an address, a header or a body counts. | `src/proxy.ts`, `src/lib/supabase/` |
| One person's answers | `private, no-store` on everything under `/api/`, except the two routes in `KEPT_BY_BROWSER`, which say `private` themselves. An answer that hands out a renewed session is never kept either, not even of a page that is the same for everybody. | `src/lib/supabase/middleware.ts` |
| A change that depends on what is there | Read and written in one transaction that holds the row (`for update`), or, where there is no row yet, a name such as `check-ins:<user>` (`holdOn`). | `src/lib/db/hold.ts` |
| The words of a note | Each save says which version it was typed into. If that isn't the one kept, nothing is written and the person is asked. Leaving the note keeps both. | `src/modules/mind/lib/directory/edit.ts`, `note-saver.ts`, `keep-both.ts` |
| Settings on two devices | Each save says what it started from, and only what changed since is put on top of what is kept. | `mergePreferences` in `src/lib/preferences/schema.ts` |
| An offer in Ask | Taken before it is done, so a second tap finds it taken. It is free again after a failure. | `src/modules/mind/lib/ai/ask/kept-offer.ts` |
| One long job per person | Started under a lock, and picked up again only once it has been quiet for a while. | `src/modules/mind/lib/ai-jobs/run.ts` |
| Calls to brokers | Never inside a transaction that others wait for, two at a time, and one renewal for each person. | `src/modules/money/lib/signins.ts`, `src/lib/turns.ts` |
| Feeds being read | For the whole app, not per person: 24 sites at once, one request at a time to the same site, four being stored. What was read goes to the feed as it is by then, so a new name, folder or address counts. | `src/modules/mind/lib/rss/sync.ts` |
| Work that takes a while | What it read at the start may have changed. It looks again, under a lock, before it writes, and leaves alone what someone changed meanwhile. | `src/modules/mind/lib/directory/organize.ts`, `src/modules/money/lib/ibkr/sync.ts` |
| Two people in one browser | Everything in `localStorage` goes through `ownStorage`, which keeps it under the person's name. A tab that belongs to someone who is signed out loads again. | `src/lib/settings.ts`, `src/components/shell/same-person.tsx` |
| The database | One pool for each server, `DATABASE_POOL_MAX` connections (10). Anything over a minute, or 20 seconds of waiting for a lock, is ended. | `src/lib/db/index.ts` |

## When adding something

- Reading a value, working something out and writing it back needs a transaction that holds the row. Take locks in the order the code nearby does.
- What was read before asking another service or a model is old by the time the answer is there. Check it again in the transaction that writes.
- Inside a transaction use `tx` for everything, and don't wait for another service.
- Anything that can be tapped twice, sent twice or delivered twice needs a key of its own that the database keeps unique, or a check under a lock.
- Look things up by id **and** `userId`, also when they're reached through another row.
- Keep things in the browser with `ownStorage`, not `localStorage`.

## Checking it

All of it uses a local test database and made-up people, who are removed again.

```sh
# Each thing that once went wrong, at the level of the database
TEST_DATABASE_URL=postgresql://postgres@localhost:5432/test npx vitest run --config vitest.db.config.ts at-once

# Six browsers at once, a shared computer, a tab left open, a note and the settings on two devices
npm run build:e2e
E2E_DATABASE_URL=postgresql://postgres@localhost:5432/test npx playwright test e2e/crowd.spec.ts --trace off

# Up to 48 visitors, what may be cached, the same thing many times at once, and what nobody should send
CROWD_DATABASE_URL=postgresql://postgres@localhost:5432/test npm run test:crowd
```

The first two also run with the other tests. Everyone made up has a mark of their own in all they keep, so anything that reaches the wrong person is recognised by it.
