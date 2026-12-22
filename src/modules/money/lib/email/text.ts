import { parseDocument } from "htmlparser2";
import { isTag, isText, type ChildNode } from "domhandler";

const BLOCK = new Set(["p", "div", "br", "tr", "table", "li", "h1", "h2", "h3", "h4"]);

/** An HTML email as lines of text, a table row to a line. */
export function htmlToText(html: string): string {
  const parts: string[] = [];
  const walk = (nodes: ChildNode[]) => {
    for (const node of nodes) {
      if (isText(node)) parts.push(node.data.replace(/\s+/g, " "));
      else if (isTag(node) && !["style", "script", "head", "title"].includes(node.name)) {
        if (BLOCK.has(node.name)) parts.push("\n");
        walk(node.children);
        if (BLOCK.has(node.name)) parts.push("\n");
        else if (node.name === "td" || node.name === "th") parts.push(" ");
      }
    }
  };
  walk(parseDocument(html).children);
  return parts
    .join("")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
