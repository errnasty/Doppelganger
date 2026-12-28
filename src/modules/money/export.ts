import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { rowsOf, type ExportParts } from "@/lib/export/rows";
import {
  accountBalances,
  accounts,
  categories,
  emailIngestLog,
  holdingCosts,
  holdingDays,
  holdings,
  investmentFlows,
  moneySettings,
  rules,
  budgetChanges,
  savingsGoals,
  statementImports,
  trades,
  transactions,
} from "./db/schema";

/** Money's part of someone's own copy of their data. Never a token or the forwarding address, which are keys. */
export const exportMoney = (userId: string): ExportParts => ({
  settings: rowsOf(moneySettings, userId),
  accounts: rowsOf(accounts, userId),
  balances: rowsOf(accountBalances, userId),
  categories: rowsOf(categories, userId),
  budgetChanges: rowsOf(budgetChanges, userId),
  savingsGoals: rowsOf(savingsGoals, userId),
  transactions: rowsOf(transactions, userId),
  rules: rowsOf(rules, userId),
  imports: rowsOf(statementImports, userId),
  bankAlerts: rowsOf(emailIngestLog, userId, ["messageId", "fingerprint"]),
  holdings: rowsOf(holdings, userId),
  holdingDays: rowsOf(holdingDays, userId),
  holdingCosts: rowsOf(holdingCosts, userId),
  trades: rowsOf(trades, userId),
  investmentFlows: rowsOf(investmentFlows, userId),
});

/** Every transaction as a table's rows, newest first, with names in place of IDs. */
export async function transactionRows(userId: string): Promise<(string | number | null)[][]> {
  const rows = await db
    .select({
      day: transactions.day,
      account: accounts.name,
      merchant: transactions.merchant,
      category: categories.name,
      amount: transactions.amount,
      currency: accounts.currency,
      originalAmount: transactions.originalAmount,
      originalCurrency: transactions.originalCurrency,
      description: transactions.description,
      note: transactions.note,
      source: transactions.source,
      friendsPart: transactions.friendsPart,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(eq(transactions.userId, userId))
    .orderBy(desc(transactions.day), desc(transactions.createdAt), desc(transactions.id));
  return [
    ["Date", "Account", "Merchant", "Category", "Amount", "Currency", "Original amount", "Original currency", "Bank's text", "Note", "Added from", "Friends' part"],
    ...rows.map((r) => Object.values(r)),
  ];
}
