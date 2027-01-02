/** One stretch of `was` that became `text`. */
type Change = { from: number; to: number; text: string };

function changeOf(was: string, now: string): Change | null {
  if (was === now) return null;
  const most = Math.min(was.length, now.length);
  let start = 0;
  while (start < most && was[start] === now[start]) start++;
  let end = 0;
  while (end < most - start && was[was.length - 1 - end] === now[now.length - 1 - end]) end++;
  return { from: start, to: was.length - end, text: now.slice(start, now.length - end) };
}

const ending = (text: string) => (/\s$/.test(text) ? "" : "\n\n");

/**
 * The same text changed in two places, as one: both changes where they were
 * made. Where they touch the same lines, those lines are there twice, theirs
 * first: whoever wrote them can tidy up, and nothing is gone.
 */
export function keepBoth(was: string, mine: string, theirs: string): string {
  const [a, b] = [changeOf(was, mine), changeOf(was, theirs)];
  if (!a || mine === theirs) return theirs;
  if (!b) return mine;
  const apply = (...changes: Change[]) =>
    changes.sort((x, y) => y.from - x.from).reduce((text, c) => text.slice(0, c.from) + c.text + text.slice(c.to), was);
  // Apart from each other.
  if (a.to < b.from || b.to < a.from) return apply(a, b);
  // Both only added something, at the same place.
  if (a.from === a.to && b.from === b.to) return apply({ ...a, text: /^\s|^$/.test(a.text) || /\s$/.test(b.text) ? b.text + a.text : `${b.text}\n${a.text}` });
  // The whole lines around both, as each of them has it.
  const from = was.lastIndexOf("\n", Math.min(a.from, b.from) - 1) + 1;
  const next = was.indexOf("\n", Math.max(a.to, b.to));
  const to = next < 0 ? was.length : next;
  const as = (c: Change) => was.slice(from, c.from) + c.text + was.slice(c.to, to);
  const [first, second] = [as(b), as(a)];
  return was.slice(0, from) + (second.trim() ? first + (first.trim() ? ending(first) : "") + second : first) + was.slice(to);
}
