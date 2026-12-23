# To do

What only you can do, most useful first. Updated 24 December 2026.

The app is live at https://doppelganger-production.up.railway.app (Railway project `vitals`, service
`doppelganger`).

## Now

- [ ] **Backups in Railway.** Turn on point-in-time recovery for the `Postgres` service, or ask Claude to. It saves every
      change to a Railway bucket and can go back to any moment in about the last four weeks. The database restarts once.
      Restoring makes a second database beside the live one, so nothing is overwritten. It covers only what happens after
      it is turned on, and it is in the same Railway account as the app, so keep the next item too.
- [ ] **Look at Settings → Help → Connections.** Anything marked "Needs a look" says what to do.
- [ ] **Download your own copy** now and then, and keep it outside Railway: Settings → Backup and reset → Download
      everything.
- [ ] **Review:** Money → Transactions → Review → **File … for me**, then check **Filed for you**.
- [ ] **Budgets:** Money → Budgets. "Left to spend today" on Home needs them.

## Soon

- [ ] **Old book files:** in the Supabase dashboard, Storage → `books` → Empty bucket, then Delete bucket. Only you can do
      this one. Their text is already in the app.
- [ ] **Past transactions:** Money → Transactions → Import, with the CSV files your bank lets you download.
- [ ] **Unknown costs:** where a holding says its cost isn't known, type the average your broker's app shows.
- [ ] **Tiger Brokers**, if you use it: Money → Investments → Connect Tiger. You approve it on Tiger's own page.
- [ ] **moomoo**: Money → Investments → Connect moomoo. Allow `trade:read` and leave `trade:write` off. Expect to sign in
  again about every two weeks.
- [ ] **OCBC**: export a CSV and import it in Money → Transactions → Import. Then turn on email alerts in the OCBC app,
  so new payments can come in the way DBS's do.
- [ ] **Apple Health**, for anyone with an iPhone or Apple Watch: Body → Apple Health. An export brings the history; an app
      or a Shortcut keeps it up to date.

## Check these once, as they need real accounts

- [ ] The evening reminder arrives on your phone.
- [ ] The nightly stats show a time under Connections the morning after.
- [ ] Body → Activities → "check for today's session" finds a workout from the same day.
- [ ] Tiger's sign-in works, and its first dividend shows the right amount.
- [ ] moomoo's sign-in works, and its holdings, costs and first dividend match the moomoo app.
- [ ] An OCBC file shows who was paid, not only the kind of payment.
- [ ] The first automatic delivery from an iPhone is read.
- [ ] Your Garmin training plan shows on Body, after the first Garmin sync on the new version.

If one fails, copy it from Settings → Problems (`docs/problems.md`) and send it to Claude.

## Before inviting the other two

- [ ] Use all four tabs yourself for two weeks.
- [ ] In Railway, add their emails to `ALLOWED_EMAILS` on `doppelganger`, and to `VITALS_ALLOWED_EMAILS` on `api` and `sync`
      if it is set there. Separate them with commas, then deploy. Keep your own address first: the first one is the owner,
      the only one who can change the AI model.
- [ ] Tell them what is kept, and what goes to an AI: what Ask looks up for a question, their notes and articles, and of
      money only totals, budgets and percentages. It goes to DeepSeek V4.1 Flash through OpenRouter, or to Claude for web
      search and when DeepSeek refuses. They can't change that.
- [ ] Decide how long to keep the raw Garmin data. Now it is kept for good.

## Later

- [ ] Ask Claude for the move to Next.js 16, as a piece of work of its own. Until then GitHub's package check stays red and
      the build carries three of its React fixes (`scripts/react-wakeup.cjs`).
- [ ] After a month: see whether Knowledge and the skill levels feel right, and retire Aureus.
- [ ] Clear out what the move left behind, once the nightly copy works:
  - Supabase: the old tables. Remove the old sign-up trigger together with them, or new people can't create an account.
    Ask Claude to do both. Keep the project itself, for sign-in.
  - Railway: the empty project `grateful-wonder` (Settings → Danger).

## Good to know

- Keep the Supabase project active. Sign-in still uses it. Uploads are kept as text in the main database, not as files.
- The app runs its own scheduled jobs. GitHub's workflows are only buttons for running one by hand.
- A merge into `main` doesn't go live by itself: the live app stays on one version until the next is deployed.

## Done

- [x] Materials and Garmin history moved, keys copied, sign-in pointed at the new address, old apps deleted, repository
      renamed.
- [x] Garmin and IBKR connected, race goal and weight set, OpenRouter key replaced.
- [x] The app is on the phone's home screen, with the evening reminder on.
- [x] Bank alerts are forwarded from Gmail.
