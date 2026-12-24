import { tabFor } from "@/components/shell/nav";

const SLIDE: KeyframeAnimationOptions = { duration: 320, easing: "cubic-bezier(0.4, 0, 0.1, 1)" };

/** A page about to be replaced: how far everything in it was scrolled, and what of it was out of sight. */
export type Leaving = {
  page: HTMLElement;
  from: string;
  scrolled: [Element, number, number][];
  unseen: [HTMLElement, number][];
};

let sliding: HTMLElement | null = null;

/** Call before the page is taken away: once it's out of the document its scrolling is forgotten. */
export function noteLeaving(page: HTMLElement, from: string): Leaving {
  const scrolled: Leaving["scrolled"] = [];
  for (const el of page.querySelectorAll("[data-scroller], [class*='overflow-']"))
    if (el.scrollTop || el.scrollLeft) scrolled.push([el, el.scrollTop, el.scrollLeft]);
  const unseen: Leaving["unseen"] = [];
  const { top, bottom } = page.getBoundingClientRect();
  const look = (el: Element) => {
    for (const part of el.children) {
      const box = part.getBoundingClientRect();
      if (!box.height || !(part instanceof HTMLElement)) continue;
      if (box.top >= bottom || box.bottom <= top) unseen.push([part, part.offsetHeight]);
      else if (box.top < top || box.bottom > bottom) look(part);
    }
  };
  look(page);
  return { page, from, scrolled, unseen };
}

/**
 * Slides the old page out as the new one comes in beside it. The old one is the
 * very page that was there, put back for as long as it takes and out of reach,
 * so the new one can be used from the first frame.
 */
export function slideAcross({ page: old, from, scrolled, unseen }: Leaving, page: HTMLElement, way: "forward" | "back") {
  sliding?.remove();
  sliding = old;
  old.dataset.leaving = "";
  // <html> already has the new tab's colour.
  old.dataset.tab = tabFor(from)?.id ?? "home";
  old.inert = true;
  old.setAttribute("aria-hidden", "true");
  // Putting it back lays it out again: what was out of sight only keeps its height.
  for (const [part, height] of unseen) {
    part.style.height = `${height}px`;
    part.style.contentVisibility = "hidden";
  }
  page.parentElement!.append(old);
  for (const [el, top, left] of scrolled) el.scrollTo({ top, left, behavior: "instant" });

  // What comes in is there from the start, a skeleton too, or an empty page would slide by (globals.css fades them in).
  for (const el of page.querySelectorAll<HTMLElement>(":scope > *, [data-skeleton]")) el.style.animation = "none";

  const side = way === "forward" ? 100 : -100;
  page.animate([{ transform: `translateX(${side}%)` }, { transform: "none" }], SLIDE);
  old
    .animate([{ transform: "none" }, { transform: `translateX(${-side}%)` }], SLIDE)
    .finished.catch(() => {})
    .finally(() => old.remove());
}
