import { describe, expect, it } from "vitest";
import { appLink } from "./app-link";

describe("appLink", () => {
  const link = appLink("workouts", "https://example.com/api/inbound/health", "ab_c-1");
  const fields = new URLSearchParams(link.split("?")[1]);

  it("fills in where to send, and the key", () => {
    expect(link.startsWith("com.HealthExport://automation?")).toBe(true);
    expect(fields.get("url")).toBe("https://example.com/api/inbound/health");
    expect(fields.get("headers")).toBe("Authorization,Bearer ab_c-1");
    expect(fields.get("datatype")).toBe("workouts");
  });

  it("writes spaces so that an iPhone reads them as spaces", () => {
    expect(link).not.toContain("+");
    expect(link).toContain("Bearer%20ab_c-1");
  });

  it("asks for one figure a day, but for whole workouts", () => {
    expect(fields.get("interval")).toBeNull();
    expect(appLink("healthmetrics", "https://example.com", "k")).toContain("interval=days");
  });
});
