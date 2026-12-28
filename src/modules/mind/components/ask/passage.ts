/** The lines someone is on their way to see in an item, from a source in Ask. Lost on a reload, like a search. */
let sought: { itemId: string; text: string } | null = null;

export function seek(itemId: string, text: string) {
  sought = { itemId, text };
}
export const soughtIn = (itemId: string) => (sought?.itemId === itemId ? sought.text : null);
export function found() {
  sought = null;
}
