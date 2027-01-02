import type { Edited } from "./edit";
import { keepBoth } from "./keep-both";

export type Words = { title: string; content: string };
/** What the account has: the words, and the version they are. */
export type Kept = Words & { version: string };

type Ways = {
  send: (words: Words, seen: string) => Promise<Edited>;
  /** What the account has by now. */
  fetch: () => Promise<Kept>;
};

const same = (a: Words, b: Words) => a.title === b.title && a.content === b.content;

/**
 * Saves one open note, in the order it was typed, each time saying which
 * version that was typed into. When the note was changed somewhere else since,
 * saving stops until someone says what should become of both.
 */
export function noteSaver(kept: Kept, { send, fetch }: Ways) {
  let saved = kept;
  let apart = false;
  let line: Promise<unknown> = Promise.resolve();
  let waiting = 0;

  const store = async (words: Words): Promise<Edited> => {
    if (apart) return { ok: false, changed: true, error: "This note was changed somewhere else." };
    if (same(words, saved)) return { ok: true, version: saved.version };
    const answer = await send(words, saved.version);
    if (answer.ok) saved = { ...words, version: answer.version };
    else if (answer.changed) apart = true;
    return answer;
  };
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    // The first goes at once: a page that is closing won't be there a moment later.
    const turn = waiting ? line.then(work) : work();
    waiting++;
    const over = () => void waiting--;
    line = turn.then(over, over);
    return turn;
  };

  /** Takes the newest words as the ones these were typed into, and answers with them. */
  const meet = async (): Promise<{ was: Words; now: Kept }> => {
    const was = saved;
    const now = await fetch();
    saved = now;
    apart = false;
    return { was, now };
  };
  const both = async (latest: () => Words): Promise<Words> => {
    const { was, now } = await meet();
    const words = latest();
    return {
      title: words.title === was.title ? now.title : words.title,
      content: keepBoth(was.content, words.content, now.content),
    };
  };

  return {
    isSaved: (words: Words) => same(words, saved),
    /** Changed somewhere else, and waiting for an answer. */
    isApart: () => apart,
    save: (words: Words) => inTurn(() => store(words)),
    /** Both versions in one, still to be saved. */
    keepBoth: (latest: () => Words) => inTurn(() => both(latest)),
    /** The other version, without what was typed here. */
    takeTheirs: () => inTurn(async (): Promise<Words> => (await meet()).now),
    /** The last save, with nobody left to ask: both versions, if there are two. */
    leave: (words: Words) =>
      inTurn(async (): Promise<Edited & { both?: true }> => {
        let now = words;
        let answer: Edited & { both?: true } = await store(now);
        // Someone may still be typing in the other place.
        for (let tries = 0; !answer.ok && answer.changed && tries < 3; tries++) {
          const before = now;
          now = await both(() => before);
          answer = { ...(await store(now)), both: true };
        }
        return answer;
      }),
  };
}

export type NoteSaver = ReturnType<typeof noteSaver>;
