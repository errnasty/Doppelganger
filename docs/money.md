# Money

Code in `src/modules/money`, tables in `db/migrations/0004_money.sql`. Nothing here is sent to an AI
provider, and no other module can read these tables.

## What was borrowed from Sure

Ideas only, from using and reading about it. No Sure code is in this repository.

| Idea | How it works here |
| --- | --- |
| Accounts hold balances, transactions belong to accounts | `accounts`, `account_balances`, `transactions` |
| A balance you can correct | Known balances are anchors; days between are worked out from transactions (`lib/balances.ts`) |
| Net worth and cash flow beside spending by category | The Overview screen |
| Categories and rules edited where you use them | A category picker on each review row, plus "always use this" |
| IBKR through a Flex token and query ID | `lib/ibkr` |

Simpler than the plan: merchants are a name on the transaction (rules rename them), a budget is a base
amount on a category plus an optional change for one month, and each holding carries its own price, so there are no separate tables for merchants,
budgets, securities or security prices.

## How budgets work

- **Base:** `categories.monthly_limit`, the same every month.
- **One month's change:** `budget_changes`, one row for a category and a month. That month's budget is the base plus the
  change, never below nothing. Everything that compares spending with a budget goes through `categoriesNow` in `store.ts`.
- **Suggested base:** `lib/baseline.ts`, from up to six full months before this one. It takes the middle month, or the
  average for something paid for in half the months or fewer, and rounds up. A month without payments, a first month that
  began part-way and "Split with friends" are left out. No AI is involved.

## How amounts work

- Negative is money out. What is owed on a card or loan is a negative balance.
- Setting a balance today counts everything already entered today as included. Later transactions add to it.
- Totals use the latest European Central Bank rate. A currency without one is left out, and Overview says so.
- Categories marked "between accounts" are neither income nor spending.
- A payment in another currency is booked at an estimate and waits for review.

## Bank alerts

An email-to-webhook service receives mail and posts it as JSON to `/api/inbound/email`. The payload shapes
of CloudMailin and Postmark are understood, and so is `{to, from, subject, messageId, date, text, html}`.

### Setting it up

Once, for the server:

1. Make up a secret: 20 or more letters and numbers, no symbols. Below it is `SECRET`.
2. In CloudMailin, create an address. Set the format to **JSON (Normalized)** and the target to
   `https://money:SECRET@doppelganger-production.up.railway.app/api/inbound/email`.
3. In Railway → `vitals` → `doppelganger` → Variables, set `INBOUND_EMAIL_ADDRESS` to the address CloudMailin
   gave you and `INBOUND_EMAIL_SECRET` to the secret, then deploy. Under 16 characters, the app refuses all mail.

The address must accept `+tags` (`abc123+anything@…`), because that is how the app tells people apart.

Then each person:

1. In the app: Money → Payments → Bank alerts → **Get my forwarding address**.
2. In the bank's app (DBS, POSB or UOB): turn on email alerts for card payments and transfers of any amount.
3. In Gmail on a computer: Settings → Forwarding and POP/IMAP → Add a forwarding address, and paste the app's.
4. Gmail writes to that address. Its link or code appears on the Bank alerts screen: open the link or type the code.
5. Leave general forwarding off. Pick the bank on the screen, search Gmail for the text it shows, choose Create
   filter, and tick **Forward it to** that address. Each bank has its own text and its own filter, so a second bank
   needs only steps 2 and 5. The text lists the subjects that bank gives payments. The same senders mail one-time
   passwords, so never forward everything they send. If the text changes, delete the old filter and make a new one.

### Checking that it works

Bank alerts → **Is it working?** shows the two halves apart:

- **Emails reach the app** is proven by anything that arrives: Gmail's confirmation, a test or an alert.
- **Gmail forwards by itself** is proven only by an email whose sender is the bank. Gmail doesn't forward mail that
  was there before the filter, so it takes a new payment.

One kind of alert arriving doesn't prove the others do: an old or shortened filter can pass card alerts and miss PayNow.

DBS doesn't email about everything. Bus and train rides had no alert in the samples seen, and contactless NETS payments
only had one from about S$10. Importing the bank's file fills these in.

**Send a test** listens for 30 minutes. Forward any alert by hand to the address: the screen shows what was read and
which account it would go into. A test is never booked (`ingestEmail` answers `test`), because anyone could type a
forwarded message.

### What gets booked

An email is booked only when it comes from a
known bank, reads as an ordinary completed payment, and names exactly one open account. Everything else
waits in the review queue and is in no balance.

**UOB** writes one sentence for each kind of payment, and `UOB_FORMS` has one pattern for each. The PayNow-received
wording is from a real email; the rest follows samples others have published, so check the first real one of each.

- "You made/scheduled a transfer" covers both, so it waits in Review.
- PayNow money received names no sender. It is booked, but only a rule files it: two may be from different people.
- A reversal is booked only against the payment it gives back, under the same category. Without one it waits.
- A refund is booked as money back.
- The FAST status email has no amount. It is passed over, unless it says the transfer failed.

**Adding a bank:** add a parser to `PARSERS` in `lib/email/parsers.ts` and a fixture test, and its Gmail text to `BANKS`
in `components/alerts-screen.tsx`. The DBS one reads
card, PayNow and NETS payments and transfers received, in the wording DBS used in December 2026. Contactless NETS payments come from `dbsalert@dbs.com`, sometimes with no shop: those wait
in Review.

### The same payment twice

Alerts, files and typing can all tell of one payment, so each is checked against what the account holds:

- **The same email again**, under the same ID or another, adds nothing if its text has a time of day in it.
- **An alert for a payment typed in or in a file on that day** adds nothing, and is marked "Already here".
- **Anything less certain**, such as one a day off or a card and a PayNow alert for one amount, waits in Review with
  the payment it may be.
- **Typing one in** that is like another within a day asks first.

An alert remembers the payment it became. Taking a file back puts the alerts it settled back in Review.

An email's text is kept only while it waits. After 30 days the text and what was read from it are cleared; a payment
still waiting keeps its amount, day and shop.

## Bank files

For the months before the alerts started: Money → Payments → Import takes one or more CSV files from the bank's
website. The file is read in the browser for a preview, then again on the server to add it, and is never stored.

- **Which files.** Written for DBS and POSB, whose files name the account, its cards and the real purchase date. Another
  bank's file works when it has a date, a description, and money in and out in separate columns (or a minus sign).
- **OCBC** splits a payment over two lines. For an account, the second line says who was paid; for a card, it says where
  abroad and in which currency. Both are joined to the payment above them. This follows a public description of OCBC's
  layout, not a file of our own, so check the first real one.
- **Card numbers** are cut to their last 4 digits before anything is saved or compared.
- **Which day.** A card payment is dated by the day it was made, which the text holds ("18DEC"), not the day it settled.
- **Nothing twice.** Every line has a key made from its date, amount and text, so files may overlap. A payment that is
  already there from an alert (a day either way) or typed in (3 days either way) is skipped. If an alert's amount was
  estimated from another currency, the bank's exact amount replaces it.
- **Balances.** The file's own balance is kept for its date, unless one was already set for that day. Today's balance
  doesn't change.
- **Categories.** A rule comes first, then what the same place was filed under last, then a guess (see "Filing by
  itself"). The rest wait in Review, where one answer files everything at that place.
- **Undo.** Each file can be removed again on the same screen, with the balance it set and the card endings it added.

## Filing by itself

`lib/filing.ts` files imported payments, bank alerts, and anything waiting when someone taps "File for me" in Review. It
asks a rule first, then what its owner chose for the same place, then `lib/bank-file/guess.ts`: well-known names, words
that say what a place is ("noodles", "dental", "church"), and PayNow to or from a person. These are fixed rules in the
app. No payment is sent to an AI.

- A guess is marked (`filed_by_app`) and listed under "Filed for you" until its owner says it is right, changes it or
  puts it back. A guess never counts as an answer for the next payment; a change does.
- PayNow with a person goes to "Split with friends" under 200; from there on it may be rent or a loan, so it waits. DBS
  hides the names of people paid ("JANXX DOX"), which is how they are told from shops.
- An amount estimated from another currency always waits.

## Splitting a payment

Someone who paid for a group says how many people there were, or what their own part was. Their share counts in the
payment's own category, and the friends' part under "Split with friends". What friends pay back goes there too, so it
comes off again. Until then it counts as spent, because that money did go out. The account always shows the whole
payment.

Totals read the view `payment_parts`, which has two rows for a split payment. Balances and matching read `transactions`.

## Savings

`/money/savings`, under Insights in the menu, as the budgets are. The sums are in `src/modules/money/lib/saving.ts`, without a database or AI.

- It goes by the same full months as the budgets, six at most, and says nothing before there are three.
- A category's target is the mean of its best third of months, rounded up as budgets are. Categories bought now and then,
  small differences, "Split with friends" and giving are left out, and regular bills count as they are.
- "Once less a week" is only shown for places paid at least four times a month.
- Bills to look at leave out ones that vary and ones above a tenth of the month's spending, which are rent or a loan.
- Picking some sets their monthly budgets. Undo puts the old ones back.

## Insights

`/money/insights?by=week|month|quarter|year&at=<a day in it>`. The sums are in `src/modules/money/lib/insights.ts`, which
has no database in it; `loadInsights` hands it the period's payments and those of the one before.

- The cash flow picture (`lib/flow.ts` places it, `flow-chart.tsx` draws it) shows what came in on the left and where it
  went on the right. Each side has up to eight bands and gathers the rest, and every band has room for its name. When more went
  out than came in, the difference is "From savings". The names are ordinary lists, so a screen reader gets the same picture.
- A period that is still running is compared with the same number of days of the one before. When the records don't go
  back to the start of that one, nothing is compared.
- Refunds lower spending. Transfers count nowhere and giving has its own figure, as on Overview. Payments nobody has
  sorted are listed as "No category yet".
- The daily bars leave out the regular bills, and the line below says how much that was. The total above them has everything.
- "A usual week" is the median of each weekday, so one rent payment doesn't make Tuesdays look dear. It needs three of
  each day.
- Weeks start on Monday. A quarter's bars are weeks, cut at its first and last day.
- "Regular bills" (`lib/bills.ts`) shows only on the period that is still running. It looks back 400 days for payments to
  one place that come a month, a quarter or a year apart, on about the same date. Three in a row are enough at one price;
  a bill that varies takes four. A place paid more than four times a month is somewhere you go, not a bill. Giving and
  transfers are left out, and a bill that didn't come when it was due drops off by itself.
- The idea of reports by period comes from Sure; none of its code is used (it is AGPL).

## Net worth and savings goals

Net worth starts hidden each time Overview opens, chart included; **Show** reveals it until you leave. It hides the
total from someone looking over your shoulder and isn't a lock. Account balances stay visible.

**Closing an account** takes its money out of net worth from that day (`accounts.closed_on`); the days before keep it, and
its payments stay. It's listed under "Closed accounts" on Overview, to reopen or delete. Adding an account that looks like
one already there, open or closed, says so first (`same-account.ts`). A bank file with most of its lines already in another
account is refused, or every payment in it would count twice.

A goal has a name, an amount and, if you like, a date. It follows either an amount you update yourself or one account, in
that account's currency. Goals on the same account share what's in it, so nothing counts twice: the one due first fills up
first, and the last keeps what's over (`shareOut` in `lib/goals.ts`, which also works out what is left and what that is a
month). Deleting the account keeps the goal and starts it at zero, by hand.

## Transfers between your own accounts

A move is two payments, one in each account, and each has the other in `pair_id`. Both are filed under a category of the
kind "transfer", so they are in no spending. `lib/transfers/match.ts` decides and `lib/transfers/link.ts` reads and
writes; no AI is involved. It looks when an email, a file or a payment comes in, and once a day.

- **Certain:** the same amount in the same currency, at most 3 days apart, and either the bank named the other account, one
  side is already filed as a transfer, or it paid off a card. These are linked.
- **Only the amount and days fit,** or two accounts fit equally well: Review asks. "No" is remembered (`apart`).
- **Never touched:** what its owner filed as something else.
- **Only one side was seen:** when the bank named the other account, the app writes the other side down itself (source
  `transfer`). DBS does so in its "Funds Transfer to own account" email, and a file does by the account number. The other
  account's own file or email later matches that payment and isn't added again. An account whose file already covers those
  days is left alone.
- **An own-account email still waiting** is read again once a day, in case its account has been added since (`rereadMoves`).
- **The bank named an account the app doesn't know:** Review asks which one it is and saves its ending, so the next one
  needs nobody.
- Filing one side as something else, or **Not a transfer**, ends the link and removes a side the app wrote down.

Net worth counts money that has left one account and isn't in the other yet. For a broker, that is until its report
counts the deposit, or a week if it never does.

## Tithes and other giving

A category of the kind "giving" is in neither spending, budgets nor "left to spend today". Money shows it on its own card
(this month, this year, and the share of money in), and as a column in Cash flow, where "Left" is what remains after it.
Ask gets the monthly total, like the other totals.

## Yahoo Finance

`lib/market` adds what brokers don't report: up to five years of prices, dividends, the 52-week range, the exchange and the
sector. It uses the addresses Yahoo's own pages use. They are not an official service and have no agreement behind them, so
they can stop at any time; a holding then shows only what the broker says.

- A symbol is only taken for the same thing when the currency matches and the price on the broker's day is within 5%.
- Answers are kept in `market_data` for an hour, or a day when nothing matched. The table holds symbols and public prices, no
  owner. It is read when someone opens a holding, never on a schedule.
- Value and gain always use the broker's price. `YAHOO_URL` points elsewhere for tests.

## IBKR

The app runs `/api/cron/money` itself every day at 06:40 UTC: exchange rates, then each report. The query
needs Account Information, NAV in Base, Open Positions, Trades and Cash Transactions; the screen names any
that is missing. Tokens are sealed with `APP_ENCRYPTION_KEY`.

A report only says what a holding is worth now, so `holding_days` keeps one price a day from 2026-12-22 on. Before
that, a holding's chart joins the prices of its own trades. Trades are matched to a holding by symbol and currency,
and dividends by the symbol IBKR puts first in their description. The report goes back 365 days, so the screen
leaves out "Held since" for an older first purchase that isn't known.

A holding with no cost in the report gets one from its trades. When those start too late, `findOlderTrades`
(`lib/ibkr/sync.ts`) asks for the report a year further back at a time until every cost is known or there is nothing
earlier. Only trades are kept from those, and `broker_connections.trades_from` says how far it has looked.

## Tiger Brokers

Each person signs in on Tiger's own page (OAuth device sign-in, as in Tiger's open-source client). Nothing has to be
registered or set beforehand, and `APP_ENCRYPTION_KEY` seals the tokens. Only the read scopes for accounts and orders
are asked for, and a token that comes back able to trade is revoked and refused.

`lib/tiger/read.ts` turns Tiger's answers into the same statement IBKR's report becomes: worth and holdings must
arrive, while past value, trades and dividends may be missing and are then named on screen. The first update asks for
a year of orders, 89 days at a time; later ones ask for the last 89 days. Dividend records are read from fields
Tiger's client doesn't document, so check the first real ones.

The server needs to reach `openapi-oauth2.tigerfintech.com` and `openapi.tigerfintech.com`.

## moomoo

Each person signs in on moomoo's own page (OAuth 2.1 with PKCE), which sends them back to
`/money/investments/moomoo`. The app registers itself with moomoo each time someone starts, so there is nothing to set
up beforehand beyond `APP_ENCRYPTION_KEY`, which seals the tokens and the sign-in that's waiting. The link back only
finishes for the person who started it.

- **Reading only.** moomoo lets the person choose what to allow. A sign-in that comes back able to trade
  (`trade:write`) is dropped without being kept, because moomoo has no way for an app to hand it back.
- **It ends by itself.** moomoo's renewal token lasts 14 days unless moomoo changes it. After that the app asks for a new
  sign-in and keeps the holdings as they were.
- **Disconnecting** makes this app forget the sign-in. To end it at moomoo too, use the Developer Console on
  open.moomoo.com.

`lib/moomoo/read.ts` turns the answers into the same statement as the other brokers:

- **Cost** is the value less the unrealized gain. moomoo's own cost price is "diluted": profit from earlier sales lowers it.
- **Trades** come from filled orders, a year of them at first and 89 days after that. Fees would take one more request per
  order, so they're left out.
- **Dividends, deposits and interest** come from the cash records, which name no currency. It is worked out from the
  share, or from the balance each record left. Where neither settles it, the payment is left out and the screen says so.

`lib/answers.ts`, `lib/oauth.ts` and `lib/signins.ts` hold what Tiger and moomoo share: reading an answer safely, talking
to a sign-in server, and keeping one person's sign-in.

The server needs to reach `webapi.moomoo.com`.

## Tests

- `npm test`: balances, rules, rates, alert formats, IBKR reports, Tiger's and moomoo's sign-ins and answers.
- `TEST_DATABASE_URL=… npm run test:db`: storage, and that one person can't read or change another's money.
- `e2e/money.spec.ts`: from first account to a filed alert.

## How Investments works things out

The sums are in `src/modules/money/lib/portfolio.ts`, and what comes from Yahoo Finance is in `src/modules/money/world.ts`.

- **Return** is time-weighted: each day's change without that day's deposits, multiplied together. Brokers date a deposit a day
  or so away from the report that has it, so each is moved to the nearby report that jumped by about as much.
- **World index** is VWRA, which keeps its dividends, in the person's currency. **Value vs index** is what they have, less what
  the same deposits on the same days would be worth in it. The switch is a preference (`layout.worldIndex`).
- **Dividends** count for a holding when their description starts with its symbol, after tax, since it was first held.
- **Currency effect** compares today's exchange rate with the average rate on the days it was bought. A holding whose purchases
  don't add up to what is held is left out and named.
- **Sales** use the broker's own realised gain when the report has one, else the average cost of the trades before it.
- **Allocation:** a holding's type is guessed from its name until someone sets it. Targets add up to 100% or aren't set.
- Only symbols go to Yahoo Finance, never amounts. Prices are kept for 12 hours.
