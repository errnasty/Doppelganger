import { isStill } from "./motion";

/**
 * Brings something to the top of the screen it is in. Only that screen moves:
 * scrollIntoView also pushes up the frame around it, with the box for typing,
 * when there isn't enough below to reach the top.
 */
export function bringToTop(el: Element | null | undefined) {
  const box = el?.closest("[data-scroller]");
  if (!el || !box) return;
  const top = box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop);
  box.scrollTo({ top, behavior: isStill() ? "instant" : "smooth" });
}
