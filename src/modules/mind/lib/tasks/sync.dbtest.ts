import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { directoryItems, directoryTasks } from "@/modules/mind/db/schema";
import { syncDirectoryTasks } from "./sync";

const [ADA, NOTE] = [randomUUID(), randomUUID()];
const tasks = () =>
  db
    .select({ id: directoryTasks.id, text: directoryTasks.text, done: directoryTasks.done })
    .from(directoryTasks)
    .where(eq(directoryTasks.itemId, NOTE))
    .orderBy(asc(directoryTasks.lineIndex));

beforeAll(async () => {
  await db.insert(profiles).values({ id: ADA });
  await db.insert(directoryItems).values({ id: NOTE, userId: ADA, kind: "user_note", title: "A note" });
});
afterAll(async () => {
  await db.delete(profiles).where(eq(profiles.id, ADA));
});

it("keeps a task's id while its words stay the same, also when it is ticked, moved or there twice", async () => {
  await syncDirectoryTasks(ADA, NOTE, "- [ ] One\n- [ ] Two\n- [ ] Two");
  const [one, two, twin] = await tasks();
  await syncDirectoryTasks(ADA, NOTE, "- [ ] New\n- [x] Two\n- [ ] Two\n- [ ] One");
  const after = await tasks();
  expect(after.slice(1)).toEqual([{ ...two, done: true }, twin, one]);
  expect([one.id, two.id, twin.id]).not.toContain(after[0].id);
  await syncDirectoryTasks(ADA, NOTE, null);
  expect(await tasks()).toEqual([]);
});

it("doesn't bring tasks back twice when two saves come at once", async () => {
  await Promise.all(["- [ ] One", "- [x] One", "- [ ] One"].map((text) => syncDirectoryTasks(ADA, NOTE, text)));
  expect(await tasks()).toHaveLength(1);
});
