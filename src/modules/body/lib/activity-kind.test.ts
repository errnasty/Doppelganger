import { expect, it } from "vitest";
import { kindOf } from "./activity-kind";

it.each([
  ["trail_running", "run"],
  ["treadmill_running", "run"],
  ["open_water_swimming", "water"],
  ["indoor_rowing", "boat"],
  ["mountain_biking", "ride"],
  ["virtual_ride", "ride"],
  ["hiking", "climb"],
  ["casual_walking", "walk"],
  ["strength_training", "lift"],
  ["resort_skiing", "snow"],
  ["basketball", "ball"],
  ["soccer", "field"],
  ["indoor_cardio", "cardio"],
  ["other", "other"],
])("knows what %s is", (type, kind) => expect(kindOf(type)).toBe(kind));
