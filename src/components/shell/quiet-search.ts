const FIELD = ":is(.astryx-selector-search, .astryx-multi-selector-search) input";
const touch = () => matchMedia("(pointer: coarse)").matches;

const field = (e: Event) => (e.target instanceof HTMLInputElement && e.target.matches(FIELD) ? e.target : null);

/**
 * A drop-down with a search field puts the cursor in it when it opens. On a
 * touch screen that brings up the keyboard, over the options someone came to
 * tap. This keeps the keyboard away until they tap the field itself.
 */
export function quietSearch() {
  // The browser asks which keyboard to show after these have run.
  const onFocus = (e: Event) => {
    const input = field(e);
    if (input && touch() && input.inputMode !== "search") input.inputMode = "none";
  };
  const onTap = (e: Event) => {
    const input = field(e);
    if (input) input.inputMode = "search";
  };
  const onLeave = (e: Event) => field(e)?.removeAttribute("inputmode");
  document.addEventListener("focusin", onFocus, true);
  document.addEventListener("pointerdown", onTap, true);
  document.addEventListener("focusout", onLeave, true);
  return () => {
    document.removeEventListener("focusin", onFocus, true);
    document.removeEventListener("pointerdown", onTap, true);
    document.removeEventListener("focusout", onLeave, true);
  };
}
