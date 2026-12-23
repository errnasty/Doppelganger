import { expect, it } from "vitest";
import { cn } from "./utils";

it("lets a later class replace an earlier one, the app's own sizes included", () => {
  expect(cn("h-control-lg px-3", "h-7")).toBe("px-3 h-7");
  expect(cn("text-sm", "text-2xs text-muted-foreground")).toBe("text-2xs text-muted-foreground");
  expect(cn("text-note text-warning", "text-xs")).toBe("text-warning text-xs");
});
