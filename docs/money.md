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

Simpler than the plan: merchants are a name on the transaction (rules rename them), a budget is a monthly
limit on a category, and each holding carries its own price, so there are no separate tables for merchants,
budgets, securities or security prices.

## How amounts work

- Negative is money out. What is owed on a card or loan is a negative balance.
- Setting a balance today counts everything already entered today as included. Later transactions add to it.
- Totals use the latest European Central Bank rate. A currency without one is left out, and Overview says so.
- Categories marked "between accounts" are neither income nor spending.
- A payment in another currency is booked at an estimate and waits for review.

## Bank alerts

An email-to-webhook service receives mail and posts it as JSON to `/api/inbound/email`. The payload shapes
of CloudMailin and Postmark are understood, and so is `{to, from, subject, messageId, date, text, html}`.

1. Make an inbound address with the service. It must accept `+tags` (`abc123+anything@…`).
2. Point it at `https://money:SECRET@your-app/api/inbound/email`.
3. Set `INBOUND_EMAIL_ADDRESS` (without a tag) and `INBOUND_EMAIL_SECRET` on the web service.

Each person then follows Money → Transactions → Bank alerts. An email is booked only when it comes from a
known bank, reads as an ordinary completed payment, and names exactly one open account. Everything else
waits in the review queue and is in no balance.

**Adding a bank:** add a parser to `PARSERS` in `lib/email/parsers.ts` and a fixture test. Check the DBS one
against your own first alerts: its formats come from public descriptions, not from a real email.

## IBKR

`/api/cron/money` runs daily from `.github/workflows/money.yml`: exchange rates, then each report. The query
needs Account Information, NAV in Base, Open Positions, Trades and Cash Transactions; the screen names any
that is missing. Tokens are sealed with `APP_ENCRYPTION_KEY`.

## Tests

- `npm test`: balances, rules, rates, alert formats, IBKR reports.
- `TEST_DATABASE_URL=… npm run test:db`: storage, and that one person can't read or change another's money.
- `e2e/money.spec.ts`: from first account to a filed alert.
