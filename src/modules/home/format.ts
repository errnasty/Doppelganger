/** 45 → "45m", 90 → "1h 30m" */
export function duration(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

/** A skill's total: "12 hours", or the minutes while there is less than one. */
export function totalHours(minutes: number): string {
  if (minutes < 60) return duration(minutes);
  const hours = Math.floor(minutes / 60);
  return `${hours.toLocaleString("en-GB")} ${hours === 1 ? "hour" : "hours"}`;
}

export const clock = (minutes: number) =>
  new Date(Date.UTC(2000, 0, 1, 0, minutes)).toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  });
