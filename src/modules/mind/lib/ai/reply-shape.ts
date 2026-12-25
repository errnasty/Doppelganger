/** What a reply looked like, for a log: its length and how it began and ended, without a word of it. */
export function replyShape(reply: string): string {
  const text = reply.trim();
  if (!text) return "empty";
  const kind = (char: string) => (/[{}[\]<>`]/.test(char) ? char : /\p{L}|\p{N}/u.test(char) ? "text" : "punctuation");
  return `${text.length} characters, from ${kind([...text][0])} to ${kind([...text].at(-1)!)}`;
}
