import { HOME_EXTRAS, type HomeSectionId, type Preferences } from "./schema";

type Home = Preferences["home"];
const isExtra = (id: HomeSectionId) => (HOME_EXTRAS as readonly HomeSectionId[]).includes(id);

/** What starts on Home stays until it's hidden; everything else waits to be added. */
export const isOnHome = (home: Home, id: HomeSectionId) => (isExtra(id) ? home.added.includes(id) : !home.hidden.includes(id));

/** What's on Home, from the top down. */
export const onHome = (home: Home): HomeSectionId[] => home.order.filter((id) => isOnHome(home, id));

/** The change that puts one thing on Home, or takes it off. */
export function putOnHome(home: Home, id: HomeSectionId, on: boolean): Pick<Home, "added"> | Pick<Home, "hidden"> {
  const change = (list: HomeSectionId[], has: boolean) => (has ? [...list, id] : list.filter((x) => x !== id));
  return isExtra(id) ? { added: change(home.added, on) } : { hidden: change(home.hidden, !on) };
}
