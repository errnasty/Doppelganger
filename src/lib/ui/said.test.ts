import { expect, it } from "vitest";
import { saidIn } from "./said";

it("finds the reason in an answer, whatever its form", async () => {
  const said = (body: string | null, status = 401) => saidIn(new Response(body, { status }));
  expect(await said('{"error":"You\'re signed out."}')).toBe("You're signed out.");
  expect(await said("Daily limit reached.", 429)).toBe("Daily limit reached.");
  for (const nothing of ["<!DOCTYPE html><p>Bad gateway", "", null]) expect(await said(nothing, 502)).toBe("The server answered 502. Try again.");
});
