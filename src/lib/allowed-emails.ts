/**
 * Who may use this deployment. Doppelgänger is for a fixed handful of people,
 * so beyond Supabase's own sign-up settings the app checks every signed-in
 * user against ALLOWED_EMAILS (comma-separated, case-insensitive) and whoever
 * the owner let in from Settings (people/list.ts). Ask `mayUseApp`, which knows
 * both. Vitals takes this app's word for it.
 *
 * Unset or empty means no restriction, which keeps local development and tests
 * working with nothing configured. Production sets it.
 */
export function parseAllowedEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Who runs this deployment: the first address in ALLOWED_EMAILS. Only they may
 * change what everyone's use is paid for with, such as the AI model. With no
 * list there are no other people to keep it from.
 */
export function isOwner(email: string | null | undefined, raw: string | undefined = process.env.ALLOWED_EMAILS): boolean {
  const [first] = parseAllowedEmails(raw);
  return !first || email?.trim().toLowerCase() === first;
}

export function isEmailAllowed(
  email: string | null | undefined,
  raw: string | undefined = process.env.ALLOWED_EMAILS,
): boolean {
  const list = parseAllowedEmails(raw);
  if (list.length === 0) return true;
  return !!email && list.includes(email.trim().toLowerCase());
}
