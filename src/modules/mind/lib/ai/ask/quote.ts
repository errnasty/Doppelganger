/** Words too common to say that two sentences are about the same thing. */
const COMMON = new Set("about after also because been before being between both could does each from have into just more most much only other over same should some such than that their them then there these they this those through under very what when where which while will with would your".split(" "));
const words = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !COMMON.has(w)));
const sentences = (text: string) => text.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|\n+|$)/g) ?? [];

/** What an answer says on the strength of [n]: each sentence that cites it. */
export function claimsOf(answer: string, n: number): string {
  const cites = new RegExp(`\\[${n}\\]|\\[[\\d\\s,–-]*\\b${n}\\b[\\d\\s,–-]*\\]`);
  const said: string[] = [];
  let last = "";
  for (const part of answer.split(/(?<=[.!?]|\])\s+|\n+/)) {
    // "It rises. [2]" cites the sentence before it.
    if (cites.test(part)) said.push(words(part.replace(/\[[^\]]*\]/g, "")).size > 2 ? part : `${last} ${part}`);
    last = part;
  }
  return said.join(" ").replace(/\[[\d\s,–-]+\]/g, "");
}

export type Quote = { before: string; lines: string; after: string };
const MOST_LINES = 3;
const AROUND_CHARS = 220;

/** The lines of a passage that say most of what was claimed, with a little around them. */
export function quote(passage: string, claim: string): Quote {
  const all = passage.split("\n[…]\n").map((part) => sentences(part));
  const wanted = words(claim);
  let best = { part: 0, from: 0, to: 1, shared: -1 };
  all.forEach((part, p) => {
    for (let from = 0; from < part.length; from++) {
      for (let to = from + 1; to <= Math.min(part.length, from + MOST_LINES); to++) {
        const shared = [...words(part.slice(from, to).join(""))].filter((w) => wanted.has(w)).length;
        // Fewer lines, when more of them add nothing.
        if (shared > best.shared || (shared === best.shared && to - from < best.to - best.from)) best = { part: p, from, to, shared };
      }
    }
  });
  const part = all[best.part] ?? [];
  const before = part.slice(0, best.from).join("");
  const after = part.slice(best.to).join("");
  return {
    before: before.length > AROUND_CHARS ? `…${before.slice(-AROUND_CHARS).replace(/^\S*\s/, "")}` : before,
    lines: part.slice(best.from, best.to).join(""),
    after: after.length > AROUND_CHARS ? `${after.slice(0, AROUND_CHARS).replace(/\s\S*$/, "")}…` : after,
  };
}

/** Text without the marks of its formatting, for a few lines shown on their own. */
export const plain = (text: string) =>
  text
    .replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, name, shown) => shown ?? name)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+](?:\s+\[[ xX]\])?)\s+/gm, "")
    .replace(/(\*\*|__|`)(.+?)\1/g, "$2")
    .replace(/\n{3,}/g, "\n\n");
