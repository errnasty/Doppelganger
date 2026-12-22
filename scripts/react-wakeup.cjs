/**
 * A webpack loader that applies one upstream React fix to the React inside
 * Next 15.5. When an answer arrives while React is drawing, that build forgets
 * to look at it again: a button stays greyed out after its save worked, or a
 * link doesn't open, until something else on the page changes. Next 16's React
 * has the fix, so delete this file and its rule in next.config.ts then.
 */
const LOST = "0 === (executionContext & 2) && prepareFreshStack(root, 0)\n";
const KEPT =
  "0 === (executionContext & 2) ? prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes)\n";

module.exports = function (source) {
  if (!source.includes(LOST)) {
    this.emitWarning(new Error("React changed: check whether scripts/react-wakeup.cjs is still needed."));
    return source;
  }
  return source.replace(LOST, KEPT);
};
