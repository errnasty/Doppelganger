import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { problems } from "@/lib/problems/db";
import { feedback } from "./db";

const [OWNER, ADA, SAMPLE] = [randomUUID(), randomUUID(), randomUUID()];
const who = vi.hoisted(() => ({ id: "", email: "", sampleOf: null as string | null }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => {
  const signedIn = async () => ({ user: { id: who.id, email: who.email }, sampleOf: who.sampleOf, error: null });
  return { requireUser: signedIn, getApiUser: signedIn };
});

const { POST: send } = await import("@/app/api/feedback/route");
const { GET: picture } = await import("@/app/api/feedback/[id]/picture/route");
const inbound = await import("@/app/api/inbound/feedback/route");
const { answerReportAction, makeKeyAction, removeKeyAction, removeReportAction } = await import("./actions");
const { allReports, myReports, reportsTodo } = await import("./store");

const as = (id: string, email: string, sampleOf: string | null = null) => Object.assign(who, { id, email, sampleOf });
const owner = () => as(OWNER, "owner@example.com");
const ada = () => as(ADA, "ada@example.com");
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

beforeAll(async () => {
  vi.stubEnv("ALLOWED_EMAILS", "owner@example.com,ada@example.com");
  await db.insert(profiles).values([{ id: OWNER, email: "owner@example.com" }, { id: ADA, email: "ada@example.com" }, { id: SAMPLE }]);
});
beforeEach(() => db.delete(feedback).where(inArray(feedback.userId, [OWNER, ADA, SAMPLE])));
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.delete(problems).where(inArray(problems.userId, [OWNER, ADA, SAMPLE]));
  await db.delete(profiles).where(inArray(profiles.id, [OWNER, ADA, SAMPLE]));
});

function post(fields: Record<string, string | Blob>) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ kind: "bug", said: "Save does nothing", screen: "/money?secret=1", device: "A phone", ...fields })) form.set(k, v);
  return send(new Request("http://localhost/api/feedback", { method: "POST", body: form }));
}
const ask = (key: string, query = "") => inbound.GET(new NextRequest(`http://localhost/api/inbound/feedback${query}`, { headers: { authorization: `Bearer ${key}` } }));
const answer = (key: string, body: object) =>
  inbound.POST(new NextRequest("http://localhost/api/inbound/feedback", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(body) }));

it("keeps a report with what had just gone wrong for that person", async () => {
  const wrong = { place: "Money", message: "It broke", version: "dev" };
  await db.insert(problems).values([
    { ...wrong, userId: ADA, code: "recent1" },
    { ...wrong, userId: ADA, code: "older1", at: new Date(Date.now() - 5 * 3_600_000) },
    { ...wrong, userId: ADA, code: "older2", at: new Date(Date.now() - 5 * 3_600_000) },
    { ...wrong, userId: OWNER, code: "theirs1" },
  ]);
  ada();
  expect((await post({ code: "older1", picture: new Blob([JPEG]) })).status).toBe(204);
  const [report] = await myReports(ADA);
  expect(report).toMatchObject({ kind: "bug", said: "Save does nothing", screen: "/money", state: "new", hasPicture: true });
  expect(report.problems.map((p) => p.code)).toEqual(["older1", "recent1"]);

  await post({ kind: "idea" });
  expect((await myReports(ADA))[0].problems).toEqual([]);
});

it("turns away nothing said, and a picture that isn't one", async () => {
  ada();
  expect((await post({ said: "  " })).status).toBe(400);
  expect((await post({ kind: "praise" })).status).toBe(400);
  expect((await post({ picture: new Blob(["<svg onload=alert(1)>"], { type: "image/png" }) })).status).toBe(400);
  expect(await myReports(ADA)).toEqual([]);
});

it("keeps what someone sends while looking at sample data as their own", async () => {
  as(SAMPLE, "ada@example.com", ADA);
  await post({});
  expect(await myReports(ADA)).toHaveLength(1);
  expect(await myReports(SAMPLE)).toEqual([]);
});

it("shows and answers a report only for who sent it and the owner", async () => {
  owner();
  await post({ said: "The owner's own", picture: new Blob([JPEG]) });
  const [mine] = await myReports(OWNER);
  const see = () => picture(new Request("http://localhost"), { params: Promise.resolve({ id: mine.id }) });
  expect((await see()).headers.get("content-type")).toBe("image/jpeg");
  expect(await reportsTodo(OWNER)).toBeNull();

  ada();
  await post({});
  const [adas] = await myReports(ADA);
  expect((await see()).status).toBe(404);
  expect(await answerReportAction({ id: adas.id, state: "done" })).toMatchObject({ ok: false, error: "Only the owner of this app can do that." });
  expect(await makeKeyAction()).toMatchObject({ ok: false });
  await removeReportAction(mine.id);
  expect(await myReports(OWNER)).toHaveLength(1);

  owner();
  expect(await reportsTodo(OWNER)).toMatchObject({ text: "1 new report" });
  expect(await answerReportAction({ id: adas.id, state: "planned" })).toMatchObject({ ok: true });
  expect((await myReports(ADA))[0].state).toBe("planned");
  expect((await allReports()).filter((r) => r.userId === OWNER || r.userId === ADA)).toHaveLength(2);
});

it("opens reports, and nothing more, to the owner's key", async () => {
  ada();
  await post({ picture: new Blob([JPEG]) });
  const [report] = await myReports(ADA);
  owner();
  const made = await makeKeyAction();
  const key = made.ok ? made.data : "";
  expect((await ask("")).status).toBe(401);
  expect((await ask("x".repeat(43))).status).toBe(401);

  const text = await (await ask(key)).text();
  const sent = (JSON.parse(text) as { reports: { id: string; from: string }[] }).reports.find((r) => r.id === report.id);
  expect(sent).toMatchObject({ from: "someone else", said: "Save does nothing" });
  expect(text).not.toContain("ada@example.com");
  expect(text).not.toContain(ADA);
  expect((await ask(key, `?picture=${report.id}`)).headers.get("content-type")).toBe("image/jpeg");

  expect((await answer(key, { id: report.id, state: "gone" })).status).toBe(400);
  expect((await answer(key, { id: randomUUID(), state: "done" })).status).toBe(404);
  expect((await answer(key, { id: report.id, state: "done", reply: "Fixed. Reload to get it." })).status).toBe(200);
  expect((await myReports(ADA))[0]).toMatchObject({ state: "done", reply: "Fixed. Reload to get it." });
  // Marked again on the screen, the reply stays.
  await answerReportAction({ id: report.id, state: "done" });
  expect((await myReports(ADA))[0].reply).toBe("Fixed. Reload to get it.");
  expect((await (await ask(key)).text()).includes(report.id)).toBe(false);
  expect((await (await ask(key, "?all=1")).text()).includes(report.id)).toBe(true);

  // Someone who is no longer the owner has no key either.
  await db.update(profiles).set({ email: "gone@example.com" }).where(eq(profiles.id, OWNER));
  expect((await ask(key)).status).toBe(401);
  await db.update(profiles).set({ email: "owner@example.com" }).where(eq(profiles.id, OWNER));
  const second = await makeKeyAction();
  expect((await ask(key)).status).toBe(401);
  await removeKeyAction();
  expect((await ask(second.ok ? second.data : "")).status).toBe(401);
});
