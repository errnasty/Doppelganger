import { expect, it } from "vitest";
import { checkIpRateLimit, isIpBlocked, requestIp } from "./ip-rate-limit";

it("goes by the host's word on who is asking, not the visitor's", () => {
  expect(requestIp(new Headers({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
  expect(requestIp(new Headers({ "x-forwarded-for": "1.2.3.4" }))).toBe("unknown");
});

it("stops at its limit", () => {
  const tries = Array.from({ length: 4 }, () => checkIpRateLimit("test", 3, 60).allowed);
  expect(tries).toEqual([true, true, true, false]);
});

it("can be asked without counting", () => {
  expect(isIpBlocked("quiet", 2)).toBe(false);
  checkIpRateLimit("quiet", 2, 60);
  expect(isIpBlocked("quiet", 2)).toBe(false);
  checkIpRateLimit("quiet", 2, 60);
  expect(isIpBlocked("quiet", 2)).toBe(true);
  expect(isIpBlocked("someone else", 2)).toBe(false);
});
