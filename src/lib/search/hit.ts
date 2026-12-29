/** Something of someone's own that search found in one of the tabs. */
export type FoundHit = {
  id: string;
  tab: "home" | "body" | "money";
  title: string;
  note: string | null;
  href: string;
};

/** The first few whose name has what was typed, any capitals. */
export function named<T>(all: readonly T[], typed: string, name: (item: T) => string, most = 3): T[] {
  const sought = typed.trim().toLowerCase();
  return all.filter((item) => name(item).toLowerCase().includes(sought)).slice(0, most);
}
