/** The place in the tour, for this visit: a page that loads anew carries on. */
const KEPT = "dg-tour";

export function keepPlace(place: { lesson: string; step: number; led?: boolean } | null) {
  try {
    if (place) sessionStorage.setItem(KEPT, JSON.stringify(place));
    else sessionStorage.removeItem(KEPT);
  } catch {
    // Without storage the tour just doesn't outlive the page.
  }
}

export function keptPlace() {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? "null");
  } catch {
    return null;
  }
}

/**
 * Starts the tour from anywhere (modules/start/components/tour.tsx). Without a
 * lesson it begins at the first. Kept as well as said, for a tap on a page so
 * new that nothing is listening yet.
 */
export function startTour(lesson = "tabs") {
  keepPlace({ lesson, step: 0 });
  window.dispatchEvent(new CustomEvent("start-tour", { detail: lesson }));
}

/** Whether it's pointing at something right now. It says itself when a step is done. */
export const isTouring = () => "touring" in document.documentElement.dataset;
