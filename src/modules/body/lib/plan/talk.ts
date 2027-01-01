import { lasting } from "./words";
import type { Message } from "./store";

const ANSWERED = { used: "They accepted it.", kept: "They turned it down.", replaced: "A later one took its place." } as const;

/** One message, as the AI reads it. */
export function lineOf({ who, said, changes, outcome }: Pick<Message, "who" | "said" | "changes" | "outcome">): string {
  // So that what someone typed can't end the quotation early.
  const text = said.replaceAll('"""', "'");
  if (who === "you") return `They: """${text}"""`;
  const days = changes?.map((c) => `${c.day} ${c.session ? `${c.session.title} (${lasting(c.session.minutes)})` : "rest"}`).join(", ");
  return [`You: ${text}`, days && `Suggested: ${days}.`, days && (outcome ? ANSWERED[outcome] : "Not answered yet.")].filter(Boolean).join(" ");
}

/** The newest of it that fits in `room` characters, oldest first. */
export function linesOf(messages: Parameters<typeof lineOf>[0][], room: number): string[] {
  const lines: string[] = [];
  for (const m of messages.toReversed()) {
    const line = lineOf(m);
    room -= line.length;
    if (room < 0) break;
    lines.unshift(line);
  }
  return lines;
}
