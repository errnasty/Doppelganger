/** Whether things should stay still: the device says so, or Settings does. */
export const isStill = (): boolean =>
  document.documentElement.dataset.reduceMotion === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The curve everything in the app settles with (tailwind.config.ts). */
export const SETTLE = "cubic-bezier(0.24, 1, 0.4, 1)";

/** A light tap in the hand when something is done. Phones that can't, such as iPhones, do nothing. */
export function buzz(pattern: number | number[] = 12) {
  if (!isStill()) navigator.vibrate?.(pattern);
}

/** Sends a picture of `el` off to one side, so what replaces it needn't wait. */
export function sendOff(el: HTMLElement | null, towards: "left" | "right") {
  if (!el || isStill()) return;
  const box = el.getBoundingClientRect();
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  Object.assign(copy.style, {
    position: "fixed",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: "0",
    zIndex: "40",
    pointerEvents: "none",
    animation: "none",
  });
  // Beside the original, so it keeps the look it has there.
  el.parentElement!.append(copy);
  const way = towards === "right" ? 1 : -1;
  copy
    .animate([{}, { transform: `translateX(${way * 70}%) rotate(${way * 5}deg)`, opacity: 0 }], { duration: 260, easing: "ease-in" })
    .finished.catch(() => {})
    .finally(() => copy.remove());
}
