// Money's tables (db/migrations/0004_money.sql). No other module imports this.
import {
  boolean,
  date,
  jsonb,
  numeric,
  pgTable,
  pgView,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { ParsedAlert } from "@/modules/money/lib/email/parsers";
import type { Allocation } from "@/modules/money/lib/portfolio";
import type { Listing } from "@/modules/money/lib/market/yahoo";

const money = (name: string) => numeric(name, { precision: 18, scale: 2, mode: "number" });
const exact = (name: string) => numeric(name, { precision: 24, scale: 8, mode: "number" });
const when = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid("id").primaryKey().defaultRandom();
const owner = () => uuid("user_id").notNull();
const account = () => uuid("account_id").notNull();

export const moneySettings = pgTable("money_settings", {
  userId: uuid("user_id").primaryKey(),
  currency: text("currency").default("SGD").notNull(),
  skipped: text("skipped").array().default([]).notNull(),
  allocation: jsonb("allocation").$type<Allocation>().default({ targets: {}, types: {} }).notNull(),
});

export type AccountKind = "cash" | "card" | "investment" | "loan";

export const accounts = pgTable("accounts", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  kind: text("kind").$type<AccountKind>().notNull(),
  currency: text("currency").notNull(),
  last4: text("last4").array().default([]).notNull(),
  brokerAccountId: text("broker_account_id"),
  closed: boolean("closed").default(false).notNull(),
  /** From this day on, a closed account holds nothing that counts. */
  closedOn: date("closed_on"),
  createdAt: when("created_at").defaultNow().notNull(),
});

export const accountBalances = pgTable(
  "account_balances",
  {
    userId: owner(),
    accountId: account(),
    day: date("day").notNull(),
    balance: money("balance").notNull(),
    setAt: when("set_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.day] })],
);

/** "giving" is money given, such as tithes: neither spending nor a move between accounts. */
export type CategoryKind = "expense" | "income" | "transfer" | "giving";

export const categories = pgTable("categories", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  kind: text("kind").$type<CategoryKind>().notNull(),
  monthlyLimit: money("monthly_limit"),
});

/** More or less than a category's usual limit, in the month that starts on `month`. */
export const budgetChanges = pgTable(
  "budget_changes",
  {
    userId: owner(),
    categoryId: uuid("category_id").notNull(),
    month: date("month").notNull(),
    amount: money("amount").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.categoryId, t.month] })],
);

/** With an account, its balance is what's saved; without one, `saved` is, kept by hand. */
export const savingsGoals = pgTable("savings_goals", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  target: money("target").notNull(),
  due: date("due"),
  accountId: uuid("account_id"),
  saved: money("saved").default(0).notNull(),
  createdAt: when("created_at").defaultNow().notNull(),
});

/** One bank file that was read in, so it can be taken back whole. */
export const statementImports = pgTable("statement_imports", {
  id: id(),
  userId: owner(),
  accountId: account(),
  /** The day of the balance it set, if it set one. */
  balanceDay: date("balance_day"),
  /** Card and account endings the account didn't have before. */
  endings: text("endings").array().default([]).notNull(),
  createdAt: when("created_at").defaultNow().notNull(),
});

export const transactions = pgTable("transactions", {
  id: id(),
  userId: owner(),
  accountId: account(),
  day: date("day").notNull(),
  amount: money("amount").notNull(),
  originalAmount: money("original_amount"),
  originalCurrency: text("original_currency"),
  description: text("description").notNull(),
  merchant: text("merchant").notNull(),
  categoryId: uuid("category_id"),
  note: text("note"),
  /** "transfer": the app wrote down the other side of a move between accounts. */
  source: text("source").$type<"manual" | "email" | "file" | "transfer">().notNull(),
  externalId: text("external_id"),
  needsReview: boolean("needs_review").default(false).notNull(),
  importId: uuid("import_id"),
  /** Filed by the app's own rules, and not checked by its owner yet. */
  filedByApp: boolean("filed_by_app").default(false).notNull(),
  /** What friends owe of it, and the category that counts in. */
  friendsPart: money("friends_part"),
  friendsCategoryId: uuid("friends_category_id"),
  /** The same money in the account it went to or came from. Each side knows the other. */
  pairId: uuid("pair_id"),
  /** Its owner said it has no other side here. */
  apart: boolean("apart").default(false).notNull(),
  createdAt: when("created_at").defaultNow().notNull(),
});

/** What friends owe once a payment's amount changes: as it was, unless that's now more than was paid. */
export const keptSplit = (amount: number) =>
  sql<number | null>`case when ${transactions.friendsPart} <= ${-amount}::numeric then ${transactions.friendsPart} end`;

/**
 * Payments as they count in totals: a split one is two rows, its owner's share
 * and the friends' part, with the payment's ID on both. Anything that adds up
 * by category reads this, and anything about balances reads `transactions`.
 */
export const paymentParts = pgView("payment_parts", {
  id: uuid("id").notNull(),
  userId: owner(),
  accountId: account(),
  day: date("day").notNull(),
  merchant: text("merchant").notNull(),
  categoryId: uuid("category_id"),
  amount: money("amount").notNull(),
  /** All of the payment, not just this part. */
  paid: money("paid").notNull(),
  friends: boolean("friends").notNull(),
}).existing();

export const rules = pgTable("rules", {
  id: id(),
  userId: owner(),
  contains: text("contains").notNull(),
  merchant: text("merchant"),
  categoryId: uuid("category_id"),
  createdAt: when("created_at").defaultNow().notNull(),
});

export const inboundAddresses = pgTable("inbound_addresses", {
  userId: uuid("user_id").primaryKey(),
  token: text("token").notNull(),
  gmailCode: text("gmail_code"),
  gmailLink: text("gmail_link"),
  /** The last email from the bank itself. */
  lastReceivedAt: when("last_received_at"),
  testStartedAt: when("test_started_at"),
  testedAt: when("tested_at"),
  /** What the test email said. Null when it wasn't an alert the app can read. */
  testReading: jsonb("test_reading").$type<ParsedAlert>(),
});

export const emailIngestLog = pgTable("email_ingest_log", {
  id: id(),
  userId: owner(),
  messageId: text("message_id").notNull(),
  sender: text("sender").notNull(),
  subject: text("subject").notNull(),
  /** "here": its payment was already in the account, as `transactionId`. */
  status: text("status").$type<"booked" | "waiting" | "ignored" | "dismissed" | "here">().notNull(),
  parsed: jsonb("parsed").$type<ParsedAlert>(),
  excerpt: text("excerpt"),
  /** Of the email's words, to know the same one sent twice. */
  fingerprint: text("fingerprint"),
  /** The payment it became or was, or while it waits, the one it may be. */
  transactionId: uuid("transaction_id"),
  receivedAt: when("received_at").defaultNow().notNull(),
});

export const brokerConnections = pgTable("broker_connections", {
  userId: uuid("user_id").primaryKey(),
  tokenEncrypted: text("token_encrypted").notNull(),
  queryId: text("query_id").notNull(),
  expiresOn: date("expires_on").notNull(),
  /** The earliest day trades were asked for; null until older ones were. */
  tradesFrom: date("trades_from"),
  lastSyncAt: when("last_sync_at"),
  lastError: text("last_error"),
});

/** One person's sign-in to a broker that has its own page for it. */
const signins = (name: string) =>
  pgTable(name, {
    userId: uuid("user_id").primaryKey(),
    clientId: text("client_id").notNull(),
    tokensEncrypted: text("tokens_encrypted"),
    pendingEncrypted: text("pending_encrypted"),
    lastSyncAt: when("last_sync_at"),
    lastError: text("last_error"),
    lastNote: text("last_note"),
  });
export const tigerConnections = signins("tiger_connections");
export const moomooConnections = signins("moomoo_connections");

export const holdings = pgTable(
  "holdings",
  {
    userId: owner(),
    accountId: account(),
    externalId: text("external_id").notNull(),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    quantity: exact("quantity").notNull(),
    price: exact("price").notNull(),
    value: money("value").notNull(),
    cost: money("cost"),
    fxToAccount: numeric("fx_to_account", { precision: 24, scale: 10, mode: "number" }).notNull(),
    day: date("day").notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.externalId] })],
);

/** Every day a holding was reported; `holdings` keeps only the latest. */
export const holdingDays = pgTable(
  "holding_days",
  {
    userId: owner(),
    accountId: account(),
    externalId: text("external_id").notNull(),
    day: date("day").notNull(),
    quantity: exact("quantity").notNull(),
    price: exact("price").notNull(),
    fxToAccount: numeric("fx_to_account", { precision: 24, scale: 10, mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.externalId, t.day] })],
);

/** What someone says a holding cost on `day`, when the broker and the trades can't tell. */
export const holdingCosts = pgTable(
  "holding_costs",
  {
    userId: owner(),
    accountId: account(),
    externalId: text("external_id").notNull(),
    day: date("day").notNull(),
    quantity: exact("quantity").notNull(),
    average: exact("average").notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.externalId] })],
);

export const trades = pgTable(
  "trades",
  {
    userId: owner(),
    accountId: account(),
    externalId: text("external_id").notNull(),
    day: date("day").notNull(),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    side: text("side").$type<"buy" | "sell">().notNull(),
    quantity: exact("quantity").notNull(),
    price: exact("price").notNull(),
    fee: money("fee").default(0).notNull(),
    currency: text("currency").notNull(),
    /** What a sale made, where the broker says so. */
    realised: money("realised"),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.externalId] })],
);

export type FlowKind = "deposit" | "dividend" | "interest" | "tax" | "fee";

export const investmentFlows = pgTable(
  "investment_flows",
  {
    userId: owner(),
    accountId: account(),
    externalId: text("external_id").notNull(),
    day: date("day").notNull(),
    kind: text("kind").$type<FlowKind>().notNull(),
    amount: money("amount").notNull(),
    description: text("description").notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.externalId] })],
);

export const fxRates = pgTable(
  "fx_rates",
  {
    currency: text("currency").notNull(),
    day: date("day").notNull(),
    perEuro: numeric("per_euro", { precision: 24, scale: 10, mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.currency, t.day] })],
);

/** What Yahoo Finance said about a symbol. The same for everyone, so it has no owner. */
export const marketData = pgTable(
  "market_data",
  {
    symbol: text("symbol").notNull(),
    currency: text("currency").notNull(),
    data: jsonb("data").$type<Listing>(),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.currency] })],
);
