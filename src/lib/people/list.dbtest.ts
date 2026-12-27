import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { like } from "drizzle-orm";
import { db } from "@/lib/db";
import { people } from "@/lib/db/schema";
import { askToBeLetIn, letPersonIn, listPeople, managesPeople, mayUseApp, takePersonOut } from "./list";

const FRIEND = "friend@people.test";
const clear = () => db.delete(people).where(like(people.email, "%@people.test"));
const seen = async (email: string) => (await listPeople()).find((p) => p.email === email)?.state;

beforeEach(async () => {
  await clear();
  delete (globalThis as { letIn?: unknown }).letIn;
  vi.stubEnv("ALLOWED_EMAILS", "owner@people.test,named@people.test");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await clear();
});

it("lets in who the owner names or adds, at once, and shuts them out at once", async () => {
  expect(await mayUseApp("owner@people.test")).toBe(true);
  expect(await mayUseApp("Named@people.test")).toBe(true);
  expect(await mayUseApp(FRIEND)).toBe(false);
  await letPersonIn(" Friend@People.test ");
  expect(await mayUseApp("FRIEND@people.test")).toBe(true);
  await takePersonOut(FRIEND);
  expect(await mayUseApp(FRIEND)).toBe(false);
  for (const nobody of [null, undefined, ""]) expect(await mayUseApp(nobody)).toBe(false);
});

it("asking gets nobody in, and changes nothing for someone who is", async () => {
  await askToBeLetIn(FRIEND);
  await askToBeLetIn(FRIEND);
  expect(await seen(FRIEND)).toBe("waiting");
  expect(await mayUseApp(FRIEND)).toBe(false);
  await letPersonIn(FRIEND);
  await askToBeLetIn(FRIEND);
  expect(await seen(FRIEND)).toBe("in");
});

it("only the owner manages it", () => {
  expect(managesPeople("owner@people.test")).toBe(true);
  for (const other of ["named@people.test", FRIEND, null]) expect(managesPeople(other)).toBe(false);
  vi.stubEnv("ALLOWED_EMAILS", "");
  expect(managesPeople("anyone@people.test")).toBe(false);
});
