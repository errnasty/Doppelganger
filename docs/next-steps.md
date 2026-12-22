# What only you can do

The code for every phase is on `claude/loving-rubin-x59y29` in both repositories. Nothing is live yet.

## 1. Switch over

- [x] Your own materials are in the new database. Copied on 2026-12-22, and every count matches Supabase: 59 documents,
      44 Directory items, 48 flashcards, 46 tags, 6 quizzes, 3 Ask conversations, 95 feeds, 32 articles, settings.
- [ ] Give the go-ahead for the switch-over. The new app gets its own address beside the old one, which keeps working.
      The old Vitals dashboard stops: the Body tab replaces it.
- [ ] Copy five keys from the old project (`grateful-wonder` → `2nd-Brain` → Variables) to the new web service in
      project `vitals`: `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `VOYAGE_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and
      `CRON_SECRET`. Never paste them anywhere else.

Nothing in Supabase is changed or deleted. Sign-in keeps using it, so the project must stay active.

## 2. After the switch-over

- [ ] Sign in, and check that your notes and your Garmin history are both there.
- [ ] In GitHub → Settings → Secrets, update `APP_URL` if the app's address changed, then enable the workflows.
- [ ] Rename the repository to `doppelganger`. It is public; if you make it private, the 15-minute reminder job
      uses more Actions minutes than the free allowance, so slow it down first.

## 3. Connect your accounts (in the app)

- [ ] **Garmin:** Body → sign in. Then set your race goal, and your weight if no scale reports it.
- [ ] **Phone:** add the app to the home screen, open it from there, and turn on the evening reminder in Settings.
- [ ] **Bank alerts:** open an account with an email-to-webhook service (CloudMailin or Postmark), then follow
      `docs/money.md`. In Gmail, forward your bank's alerts to the address shown in the app.
- [ ] **IBKR:** in Client Portal, create a Flex Query and a Flex Web Service token, and enter both in
      Money → Investments.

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
