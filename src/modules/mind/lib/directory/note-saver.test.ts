import { beforeEach, expect, it } from "vitest";
import type { Edited } from "./edit";
import { noteSaver, type Kept, type Words } from "./note-saver";

// An account with one note, as the server treats it, and devices that have it open.
let account: Kept;
let sent: string[];
let down: boolean;
const change = (words: Words) => (account = { ...words, version: `v${Number(account.version.slice(1)) + 1}` });
const open = () =>
  noteSaver(account, {
    send: async (words, seen): Promise<Edited> => {
      sent.push(words.content);
      await new Promise((r) => setTimeout(r));
      if (down) throw new TypeError("Failed to fetch");
      if (seen !== account.version) return { ok: false, changed: true, error: "This note was changed somewhere else." };
      return { ok: true, version: change(words).version };
    },
    fetch: async () => account,
  });
const words = (content: string, title = "Trip") => ({ title, content });

beforeEach(() => {
  account = { ...words("Start."), version: "v1" };
  sent = [];
  down = false;
});

it("saves in order, each on top of the one before", async () => {
  const desk = open();
  const answers = await Promise.all(["Start. A", "Start. A B", "Start. A B C"].map((text) => desk.save(words(text))));
  expect(answers.every((a) => a.ok)).toBe(true);
  expect(account.content).toBe("Start. A B C");
  expect(desk.isSaved(words("Start. A B C"))).toBe(true);
  expect(await desk.save(words("Start. A B C"))).toMatchObject({ ok: true });
  expect(sent).toHaveLength(3);
});

it("stops once the note was changed somewhere else, and goes on with both", async () => {
  const [desk, phone] = [open(), open()];
  await desk.save(words("Start. From the computer."));
  expect(await phone.save(words("Start. From the phone."))).toMatchObject({ ok: false, changed: true });
  expect(phone.isApart()).toBe(true);
  await phone.save(words("Start. From the phone, more."));
  expect(sent).toHaveLength(2);
  expect(account.content).toBe("Start. From the computer.");

  const both = await phone.keepBoth(() => words("Start. From the phone, more."));
  expect(both).toEqual(words("Start. From the computer. From the phone, more."));
  expect(await phone.save(both)).toMatchObject({ ok: true });
  expect(account.content).toBe(both.content);
});

it("takes the other one when that is what they want", async () => {
  const [desk, phone] = [open(), open()];
  await desk.save(words("Start. From the computer.", "Journey"));
  await phone.save(words("Start. From the phone."));
  const theirs = await phone.takeTheirs();
  expect(theirs).toMatchObject({ title: "Journey", content: "Start. From the computer." });
  expect(phone.isSaved(theirs)).toBe(true);
});

it("keeps both when the note is left without an answer", async () => {
  const [desk, phone] = [open(), open()];
  await desk.save(words("Start. From the computer.", "Journey"));
  expect(await phone.leave(words("Start. From the phone."))).toMatchObject({ ok: true, both: true });
  expect(account).toMatchObject({ title: "Journey", content: "Start. From the computer. From the phone." });
});

it("tries again after a lost connection", async () => {
  const desk = open();
  down = true;
  await expect(desk.save(words("Start. A"))).rejects.toThrow();
  expect(desk.isSaved(words("Start. A"))).toBe(false);
  down = false;
  expect(await desk.save(words("Start. A"))).toMatchObject({ ok: true });
});
