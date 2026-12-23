/** One story of the brief, as plain text: what's new, and the sentences after it. */
export type BriefStory = { claim: string; text: string };

const MOST_STORIES = 3;

/** Markdown and [3]-style references taken out, for a line of plain text. */
const plain = (md: string) =>
  md
    .replace(/\s*\[E?\d{1,3}\]/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\W|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

/** A claim in bold, perhaps in a list, then what's said about it. */
const STORY = /^(?:[-*]\s+|\d+[.)]\s+)?\*\*(.+?)\*\*:?\s*([\s\S]*)$/;

/**
 * The first few stories of a stored brief.
 *
 * Its first section is the lead, where each story opens with a claim in bold
 * (brief-prompts.ts). Models don't always keep to that, so a brief without any
 * bold gives its first sentence instead, and an empty one gives nothing.
 */
export function briefStories(content: string): BriefStory[] {
  const sections = content.split(/^#{1,6}\s+.*$/m).map((s) => s.trim()).filter(Boolean);
  const blocks = (sections[0] ?? "").split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+[.)])\s+\*\*)/).map((b) => b.trim());
  const stories: BriefStory[] = [];
  for (const block of blocks) {
    const found = STORY.exec(block);
    const last = stories.at(-1);
    if (found) stories.push({ claim: plain(found[1]).replace(/\.$/, ""), text: plain(found[2]).replace(/^[.,:;–—-]+\s*/, "") });
    // Some put the sentences in a paragraph of their own. "Watch:" is for the whole brief.
    else if (last && !last.text && !/^[*_]?Watch:/i.test(block)) last.text = plain(block);
  }
  if (stories.length) return stories.filter((s) => s.claim).slice(0, MOST_STORIES);

  const [, first = "", rest = ""] = /^(.+?[.!?])(?:\s+(.*))?$/.exec(plain(blocks[0] ?? "")) ?? [, plain(blocks[0] ?? "")];
  return first ? [{ claim: first.replace(/\.$/, ""), text: rest }] : [];
}
