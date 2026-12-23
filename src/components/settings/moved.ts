/** The list with one item at another place in it. */
export function moved<T extends string>(order: readonly T[], id: T, to: number): T[] {
  const next = order.filter((x) => x !== id);
  next.splice(to, 0, id);
  return next;
}
