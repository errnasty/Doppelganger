/**
 * A link that opens the Health Auto Export app with everything filled in, as its
 * own help describes: github.com/Lybron/health-auto-export/wiki. The time span is
 * left at the app's own, yesterday and today, so a day that wasn't over is sent
 * again whole.
 */
export function appLink(what: "healthmetrics" | "workouts", address: string, key: string): string {
  const fields = {
    url: address,
    name: what === "workouts" ? "Doppelganger workouts" : "Doppelganger daily figures",
    headers: `Authorization,Bearer ${key}`,
    format: "json",
    datatype: what,
    aggregatedata: "true",
    ...(what === "healthmetrics" && { interval: "days" }),
    syncinterval: "hours",
    syncquantity: "6",
    enabled: "true",
  };
  return `com.HealthExport://automation?${Object.entries(fields)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&")}`;
}
