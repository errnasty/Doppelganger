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
- [ ] Replace `OPENROUTER_API_KEY`: OpenRouter rejects the copied one ("User not found"). Until then Claude Haiku
      answers in place of DeepSeek and uses Anthropic credit. Or pick a Claude model in Settings and leave it.
- [x] Sign in with the same email and password as before. Check that your notes and your Garmin history are there.
- [x] In Supabase → Authentication → URL Configuration, set the Site URL to the new address, add
      `https://doppelganger-production.up.railway.app/**` to the redirect URLs and remove any other address.
- [x] The one-off `copy-job` service and the old Vitals dashboard (`web`) are deleted.
- [x] The Vitals server has no public address any more. The app reaches it inside Railway.

Nothing in Supabase was changed or deleted. Sign-in keeps using it, so the project must stay active.

## 2. Turn the scheduled jobs back on

The new code is in `main` since 2026-12-22, so GitHub runs the reminder and nightly stats (`home.yml`) and the daily
IBKR and exchange rate update (`money.yml`) from there. GitHub had switched the other three off after 60 days without
activity. All five have run once against the new app and worked.

The app's address is written in the five workflow files. The `APP_URL` secret is no longer used and can be deleted.

- [x] The feeds, trending and embeddings workflows are on again.
- [x] The old app is gone and the new code is in `main`.
- [ ] Rename the repository to `doppelganger`. It is public; if you make it private, the 15-minute reminder job
      uses more Actions minutes than the free allowance, so slow it down first.

## 3. Connect your accounts (in the app)

- [x] **Garmin:** signed in. Every activity shows under Body → Activities.
- [ ] Set your race goal in Body, and your weight if no scale reports it.
- [ ] **Phone:** add the app to the home screen, open it from there, and turn on the evening reminder in Settings.
- [ ] **Bank alerts:** follow "Setting it up" under Bank alerts in `docs/money.md`. It takes about 15 minutes, on a
      computer.
- [x] **IBKR:** connected.

## 4. Check what couldn't be tested without your accounts

- [ ] The first real DBS alert is read correctly. Its format came from public descriptions.
- [ ] Garmin sign-in, sync and "check for today's session" work on the live service.
- [ ] The first IBKR report loads, and the first evening reminder arrives on your phone.

If one fails, copy it from Settings → Problems (`docs/problems.md`).

## 5. Later

- [ ] After a month: see whether Knowledge and the skill levels feel right, and retire Aureus.
- [ ] Ask for the move to Next.js 16 once things are calm. Until then the build carries three of its React fixes
      (`scripts/react-wakeup.cjs`).
- [ ] After two weeks of using all four tabs: invite the other two people.
- [ ] Delete the old ePub files in Supabase Storage if you don't want them.
