/**
 * Runs as the page arrives, before React. A button is on screen for a moment
 * before it works; this remembers a tap made in that moment and makes it once
 * the button is ready. Links and typing already work by themselves.
 *
 * Ready means React has marked the element. React listens on the document and
 * can hurry to handle a tap, or swallow one it can't handle yet. So the check
 * runs right after React's listener: one added to the document while the event
 * is on its way there comes last. If React ever renames its mark, an early tap
 * is simply lost again.
 */
export const EARLY_TAPS = `(function () {
  var tap = null, until = 0;
  function ready(el) {
    return Object.keys(el).some(function (k) { return k.indexOf("__reactProps") === 0; });
  }
  function wait() {
    var el = tap;
    if (!el) return;
    if (ready(el)) { tap = null; el.click(); return; }
    if (el.isConnected && Date.now() < until) setTimeout(wait, 30);
    else tap = null;
  }
  addEventListener("click", function (e) {
    var waiting = tap;
    tap = null;
    var el = e.target instanceof Element && e.target.closest("button,[role=button],[role=tab],[role=switch]");
    if (!el || ready(el)) return;
    document.addEventListener("click", function () {
      if (ready(el) || !el.isConnected) return;
      // Sent now, the form would reload the page and lose what was typed.
      if (el.type === "submit" && el.form && !el.form.hasAttribute("action")) e.preventDefault();
      tap = el;
      until = Date.now() + 8000;
      if (!waiting) wait();
    }, { capture: true, once: true });
  }, true);
})()`;
