/** What stops working when a setting is missing on the server. Names only, never values. */
const NEEDS: [what: string, settings: string[]][] = [
  ["Everything", ["DATABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]],
  ["Body", ["VITALS_API_URL"]],
  ["Nightly Strength and Stamina", ["VITALS_SERVICE_KEY"]],
  ["Connecting a broker", ["APP_ENCRYPTION_KEY"]],
  ["Bank alerts", ["INBOUND_EMAIL_SECRET", "INBOUND_EMAIL_ADDRESS"]],
  ["The evening reminder", ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"]],
  ["Scheduled jobs", ["CRON_SECRET"]],
];

export function missingSettings(env: Record<string, string | undefined>): string[] {
  return NEEDS.flatMap(([what, settings]) => {
    const missing = settings.filter((name) => !env[name]?.trim());
    return missing.length ? [`${what} is off: ${missing.join(", ")} not set`] : [];
  });
}
