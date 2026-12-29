import { expect, it } from "vitest";
import { findSettings } from "@/components/settings/catalog";
import { named } from "./hit";

it("finds by part of a name, any capitals", () => {
  expect(named(["Deadlift", "Leg press", "Lift off"], " LIFT ", (x) => x)).toEqual(["Deadlift", "Lift off"]);
  expect(named(["a1", "a2", "a3", "a4"], "a", (x) => x, 2)).toEqual(["a1", "a2"]);
});

it("knows what people call a setting", () => {
  expect(findSettings("change my name")).toContain("profile");
});
