import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getTableName, inArray, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
/* eslint-disable no-restricted-imports -- a test may look inside the modules it checks */
import * as homeTables from "@/modules/home/db/schema";
import { exportHome } from "@/modules/home/export";
import * as mindTables from "@/modules/mind/db/schema";
import { exportMind } from "@/modules/mind/export";
import * as moneyTables from "@/modules/money/db/schema";
import { exportMoney, transactionRows } from "@/modules/money/export";
import { ensureAddress } from "@/modules/money/lib/email/ingest";
import { addTransaction, createAccount } from "@/modules/money/store";
/* eslint-enable no-restricted-imports */
import type { ExportParts } from "./rows";
import { exportStream } from "./stream";

const [ADA, BOB] = [randomUUID(), randomUUID()];
const DAY = "2026-05-10";

async function read(sections: Record<string, ExportParts>) {
  const text = await new Response(exportStream({ app: "test" }, sections, () => "failed")).text();
  return { text, json: JSON.parse(text) };
}
const everything = (id: string) => read({ home: exportHome(id), mind: exportMind(id), money: exportMoney(id) });

beforeAll(async () => {
  await db.insert(profiles).values([{ id: ADA }, { id: BOB }]);
  for (const [id, name] of [[ADA, "ada-only"], [BOB, "bob-only"]]) {
    const account = await createAccount(id, { name, kind: "cash", currency: "SGD", last4: [] }, 10, DAY);
    await addTransaction(id, { accountId: account, day: DAY, amount: -4, merchant: name, categoryId: null, note: `=HYPERLINK("x"), ${name}` });
    await db.insert(homeTables.masterySkills).values({ userId: id, name });
    await db.insert(mindTables.tags).values({ userId: id, name, slug: name });
    await db.insert(moneyTables.brokerConnections).values({ userId: id, tokenEncrypted: "sealed-token", queryId: "1", expiresOn: DAY });
  }
});
afterAll(async () => {
  await db.delete(profiles).where(inArray(profiles.id, [ADA, BOB]));
});

it("holds one person's data and nobody else's, without a key to anything", async () => {
  const { token } = await ensureAddress(ADA);
  const { text, json } = await everything(ADA);
  expect(json.money.transactions).toHaveLength(1);
  expect(json.home.skills[0].name).toBe("ada-only");
  expect(json.mind.tags[0].name).toBe("ada-only");
  for (const secret of ["bob-only", BOB, "sealed-token", token]) expect(text).not.toContain(secret);
  expect(text).not.toContain("failed");
});

it("leaves no table of someone's out by accident", async () => {
  // Pictures of books that are in the list themselves, working copies the app makes again, and keys that open something.
  const leftOut = [
    "book_covers", "article_embeddings", "document_chunks", "story_clusters", "trending_runs", "ai_jobs", "daily_briefs",
    "broker_connections", "tiger_connections", "moomoo_connections", "inbound_addresses", "push_subscriptions", "push_messages",
  ];
  const { json } = await everything(ADA);
  const lists = Object.values(json as Record<string, object>).flatMap((s) => Object.keys(s)).length - 1; // "about"
  const tables = [homeTables, mindTables, moneyTables]
    .flatMap((m) => Object.values(m))
    .filter((t) => is(t, PgTable) && "userId" in t)
    .map((t) => getTableName(t as PgTable));
  expect(tables.filter((t) => leftOut.includes(t)).sort()).toEqual([...leftOut].sort());
  expect(lists).toBe(tables.length - leftOut.length);
});

it("puts transactions in a table that can't run anything", async () => {
  const rows = await transactionRows(ADA);
  expect(rows).toHaveLength(2);
  expect(rows[1].slice(0, 6)).toEqual([DAY, "ada-only", "ada-only", null, -4, "SGD"]);
});

it("says so when a part can't be read, and still gives the rest", async () => {
  const { json } = await read({
    money: { broken: () => db.execute(sql`select * from app.no_such_table`), fine: async () => [1] },
  });
  expect(json.money).toEqual({ broken: { notIncluded: "failed" }, fine: [1] });
});
