import "server-only";
import { quietFor, type Source } from "@/lib/sources";
import { vitals, vitalsAsService } from "@/lib/vitals/client";
import { garminStatusSchema } from "@/lib/vitals/types";
import { phoneLink } from "./apple/phone";

/** Garmin is asked every six hours, and a phone sends once a day. */
const GARMIN_HOURS = 30;
const PHONE_HOURS = 72;

const dateOf = (text: string | null | undefined) => (text ? new Date(text) : null);

/** What tells the app about someone's body, and when each last did. `asService` is for when they aren't the one signed in. */
export async function bodySources(userId: string, { asService = false } = {}): Promise<Source[]> {
  const [garmin, phone] = await Promise.all([
    asService ? vitalsAsService(userId, "/garmin/status", garminStatusSchema) : vitals("/garmin/status", { schema: garminStatusSchema }),
    phoneLink(userId),
  ]);
  const at = dateOf(garmin.last_success_at);
  const quiet = !garmin.needs_login && quietFor(at, GARMIN_HOURS);
  const appleAt = phone?.lastAt ?? dateOf(garmin.apple_at);
  const phoneQuiet = phone !== null && quietFor(phone.lastAt, PHONE_HOURS);
  return [
    {
      id: "garmin",
      name: "Garmin",
      state: garmin.needs_login && !at ? "off" : garmin.needs_login || garmin.trouble || quiet ? "problem" : "working",
      at,
      says: garmin.needs_login && !at ? "Workouts, sleep and heart rate from a Garmin watch. About a minute." : garmin.trouble ?? (garmin.needs_login && at ? "Garmin signed you out. Sign in again." : quiet ? "Nothing has come from Garmin for a while." : null),
      href: "/body",
    },
    {
      id: "apple",
      name: "Apple Health",
      state: !appleAt && !phone?.problem ? "off" : phone?.problem || phoneQuiet ? "problem" : "working",
      at: appleAt,
      says: phone?.problem ?? (phoneQuiet ? "Your phone hasn't sent anything for a while." : appleAt ? null : "Workouts, sleep and heart rate from an iPhone or Apple Watch. About 10 minutes."),
      href: "/body/apple-health",
    },
    {
      id: "uploads",
      name: "Activity files",
      state: garmin.uploads ? "working" : "off",
      at: null,
      says: garmin.uploads ? `${garmin.uploads.toLocaleString("en-GB")} ${garmin.uploads === 1 ? "activity" : "activities"} so far. You add these yourself.` : "Workouts from Strava or another app, from files you download. About 5 minutes, plus a wait for Strava's email.",
      href: "/body/activities/upload",
    },
  ];
}
