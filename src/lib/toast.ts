import { toast as sonner, type ExternalToast } from "sonner";
import { explain, reportFromBrowser } from "@/lib/problems/browser";

type Message = Parameters<typeof sonner.error>[0];

/** Long enough to read a code, or copy it. */
const LONG = 10_000;
const withCode = (title: string, reason: string | null, code: string | null, options?: ExternalToast) =>
  sonner.error(title, {
    description: [reason, code && `Reference ${code}.`].filter(Boolean).join(" ") || undefined,
    duration: LONG,
    ...options,
  });

/**
 * Sonner's toast with one addition: `failure` says what couldn't be done and
 * why, and keeps it in Settings > Problems under the code it shows. Use `error`
 * for a message the server worded, and `warning` for something to fill in.
 */
export const toast = Object.assign((...args: Parameters<typeof sonner>) => sonner(...args), sonner, {
  error(message: Message, options?: ExternalToast) {
    if (typeof message !== "string") return sonner.error(message, options);
    // "Couldn't …" with no code: nobody has written this one down yet.
    const unfiled = /^(Couldn't|Could not|Failed|\w+ failed)\b/.test(message) && !/\bReference \w+/.test(message);
    return withCode(message, null, unfiled ? reportFromBrowser("Shown on screen", message) : null, options);
  },
  failure(err: unknown, title: string, options?: ExternalToast) {
    const { reason, code } = explain(title, err);
    return withCode(title, reason, code, options);
  },
});
