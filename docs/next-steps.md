# What only you can do

The app is live at https://doppelganger-production.up.railway.app (Railway project `vitals`, service
`doppelganger`). The old 2nd-Brain app was deleted on 2026-12-22. Its data is still in Supabase.

## 1. Finish the switch-over

- [x] Your own materials are in the new database. Copied on 2026-12-22, and every count matches Supabase: 59 documents,
      44 Directory items, 48 flashcards, 46 tags, 6 quizzes, 3 Ask conversations, 95 feeds, 32 articles, settings.
- [x] Vitals runs the new version, and all of its history belongs to your Supabase login. The Garmin sync works.
- [x] Copy five keys from the old project (`grateful-wonder` → `2nd-Brain` → Variables) to the new one (`vitals` →
      `doppelganger` → Variables), then deploy: `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `VOYAGE_API_KEY`,
      `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`. Never paste them anywhere else.
- [x] `OPENROUTER_API_KEY` is replaced: OpenRouter had rejected the copied one.
- [x] Sign in with the same email and password as before. Check that your notes and your Garmin history are there.
- [x] In Supabase → Authentication → URL Configuration, set the Site URL to the new address, add
      `https://doppelganger-production.up.railway.app/**` to the redirect URLs and remove any other address.
- [x] The one-off `copy-job` service and the old Vitals dashboard (`web`) are deleted.
- [x] The Vitals server has no public address any more. The app reaches it inside Railway.

Nothing in Supabase was changed or deleted. Sign-in keeps using it, so the project must stay active.

## 2. Scheduled jobs

Nothing to do. The app runs its own: the evening reminder, feeds, trending, embeddings, brokers and the nightly stats.
GitHub ran them until 2026-12-22 and skipped most of them. Its five workflows are now only buttons for running one by
hand, so making the repository private costs no Actions minutes.

- [x] The repository is renamed to `doppelganger`.

## 3. Connect your accounts (in the app)

- [x] **Garmin:** signed in. Every activity shows under Body → Activities.
- [x] Your race goal and weight are set in Body.
- [x] **Phone:** the app is on the home screen, with the evening reminder on.
- [x] **Bank alerts:** the forwarding is set up.
- [x] **IBKR:** connected.
- [ ] **Tiger Brokers:** Money → Investments → Connect Tiger. You approve it on Tiger's own page.
- [ ] **Past transactions:** Money → Transactions → Import, with the CSV files your bank lets you download.
- [ ] **Apple Health**, for anyone with an iPhone or Apple Watch: Body → Apple Health. An export brings the history; an app
      or a Shortcut keeps it up to date.
- [ ] Where a holding says its cost isn't known, type the average your broker's app shows.

## 4. Check what couldn't be tested without your accounts

- [ ] The first real DBS alert is read correctly. Its format came from public descriptions.
- [ ] Garmin sign-in, sync and "check for today's session" work on the live service.
- [x] The first IBKR report loads.
- [ ] The first evening reminder arrives on your phone.
- [ ] The first automatic delivery from an iPhone is read. The export was tested against its published form only.
- [ ] Tiger's sign-in works, and its first dividend shows the right amount.

If one fails, copy it from Settings → Problems (`docs/problems.md`).

## 5. Later

- [ ] After a month: see whether Knowledge and the skill levels feel right, and retire Aureus.
- [ ] Ask for the move to Next.js 16 once things are calm. Until then the build carries three of its React fixes
      (`scripts/react-wakeup.cjs`).
- [ ] After two weeks of using all four tabs: invite the other two people.
- [ ] Delete the old ePub files in Supabase Storage if you don't want them.
