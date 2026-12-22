/**
 * A webpack loader that applies three upstream React fixes to the React inside
 * Next 15.5. Next 16's React has them all, so delete this file and its rule in
 * next.config.ts then.
 */
const FIXES = [
  // When an answer arrives while React is drawing, this build forgets to look
  // at it again: a button stays greyed out after its save worked, or a link
  // doesn't open, until something else on the page changes.
  [
    "0 === (executionContext & 2) && prepareFreshStack(root, 0)\n",
    "0 === (executionContext & 2) ? prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes)\n",
  ],
  // The next two concern a page starting up while part of it is still arriving.
  // React retries that part, but forgets which sibling it was, so useId gives
  // other ids than the server did. Feeds and Directory then crash with "No
  // group found for id".
  ["  workInProgress.flags &= 65011714;\n", "  workInProgress.flags &= 66060290;\n"],
  // It also retries from the wrong element, so it finds a mismatch that isn't
  // there and draws the whole page again.
  [
    "      resetHooksOnUnwind(next);\n    default:\n",
    `      resetHooksOnUnwind(next);
      if (next === hydrationParentFiber) {
        popToNextHostParent(next);
        if (!isHydrating) isHydrating = !0;
        else if (null != next.stateNode) nextHydratableInstance = next.stateNode;
      }
    default:
`,
  ],
];

module.exports = function (source) {
  if (FIXES.some(([before]) => source.split(before).length !== 2)) {
    this.emitWarning(new Error("React changed: check whether scripts/react-wakeup.cjs is still needed."));
  }
  return FIXES.reduce((s, [before, after]) => s.replace(before, () => after), source);
};
