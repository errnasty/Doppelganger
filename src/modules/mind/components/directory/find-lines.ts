const HIGHLIGHT = "sought-lines";
/** Shorter than this could be anywhere. */
const FEWEST = 12;
const letters = /[\p{L}\p{N}]/u;

/**
 * Where some text is in what's drawn. Only letters and digits count, as the
 * page drops the marks its source was written with. When all of it can't be
 * found together, the start of it will do.
 */
export function rangeOf(root: Node, text: string): Range | null {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let all = "";
  const at: [node: number, offset: number][] = [];
  nodes.forEach((node, n) => {
    for (let i = 0; i < node.data.length; i++) {
      if (!letters.test(node.data[i])) continue;
      all += node.data[i].toLowerCase().slice(0, 1);
      at.push([n, i]);
    }
  });
  const wanted = [...text.toLowerCase()].filter((c) => letters.test(c)).join("");
  for (let length = wanted.length; length >= FEWEST; length = length > 200 ? 200 : Math.floor(length * 0.6)) {
    const from = all.indexOf(wanted.slice(0, length));
    if (from < 0) continue;
    const range = document.createRange();
    const [first, last] = [at[from], at[from + length - 1]];
    range.setStart(nodes[first[0]], first[1]);
    range.setEnd(nodes[last[0]], last[1] + 1);
    return range;
  }
  return null;
}

/** Marks a range without touching the page's elements, where the browser can. Returns what takes it off. */
export function mark(range: Range): () => void {
  if (typeof Highlight === "undefined" || !CSS.highlights) return () => {};
  CSS.highlights.set(HIGHLIGHT, new Highlight(range));
  return () => void CSS.highlights.delete(HIGHLIGHT);
}
