import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";

const load = createRequire(import.meta.url)("../../scripts/react-wakeup.cjs");
const react = () =>
  readFileSync("node_modules/next/dist/compiled/react-dom/cjs/react-dom-client.production.js", "utf8");

it("still finds the lines it fixes in this version of Next", () => {
  const emitWarning = vi.fn();
  const fixed = load.call({ emitWarning }, react());
  expect(emitWarning).not.toHaveBeenCalled();
  expect(fixed).toContain("prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes)");
});

it("leaves another version alone and says so", () => {
  const emitWarning = vi.fn();
  expect(load.call({ emitWarning }, "something else")).toBe("something else");
  expect(emitWarning).toHaveBeenCalledOnce();
});
