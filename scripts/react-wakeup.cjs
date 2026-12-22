/**
 * A webpack loader that applies upstream React fixes to the React inside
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
  // The last two concern a part that fails, as a missing page does, while a
  // tapped link is still loading. React tries again, has to wait for the link,
  // and shows the half it has. Next's router is in that half with most of its
  // hooks missing, so its next update takes down the whole app (error 310).
  [
    "            if (2 !== JSCompiler_inline_result) {\n",
    `            if (6 === JSCompiler_inline_result)
              wasRootDehydrated ||
                (root.errorRecoveryDisabledLanes |= renderWasConcurrent | workInProgressDeferredLane);
            else if (2 !== JSCompiler_inline_result) {
`,
  ],
  [
    "            if ((lanes & 4194048) !== lanes) break;\n",
    "            if ((lanes & 4194048) !== lanes && (lanes & 62914560) !== lanes) break;\n",
  ],
];

module.exports = function (source) {
  if (FIXES.some(([before]) => source.split(before).length !== 2)) {
    this.emitWarning(new Error("React changed: check whether scripts/react-wakeup.cjs is still needed."));
  }
  return FIXES.reduce((s, [before, after]) => s.replace(before, () => after), source);
};
