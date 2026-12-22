# What only you can do

The code for every phase is on `claude/loving-rubin-x59y29` in both repositories. Nothing is live yet.

## 1. Bring your own materials across

Only what is yours moves: documents, the Directory, tags, flashcards, quizzes, Ask conversations, settings, the list
of feeds, and the articles you starred, marked read-later or saved. The other 189,000 feed articles stay behind, and
each feed fetches its current ones again. Your Garmin history is already in the right database.

- [ ] In Railway, open the old project (`grateful-wonder`) → `2nd-Brain` → Variables, and copy the value of
      `DATABASE_URL`. Then open project `vitals` → `copy-job` → Variables, save it as `SOURCE_DATABASE_URL` and
      deploy. The copy starts by itself. Never paste the value anywhere else.
- [ ] Say that it's saved. The copy is then checked, and the switch-over waits for your go-ahead.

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
- [ ] Ask for the move to Next.js 16 once things are calm. Until then the build carries one line of its React fixes
      (`scripts/react-wakeup.cjs`).
- [ ] After two weeks of using all four tabs: invite the other two people.
- [ ] Delete the old ePub files in Supabase Storage if you don't want them.
