import { toast as sonner, type ExternalToast } from "sonner";
import { openFeedback } from "@/lib/feedback/open";
import { explain, reportFromBrowser } from "@/lib/problems/browser";

type Message = Parameters<typeof sonner.error>[0];

/** Long enough to read a code, or copy it. */
const LONG = 10_000;
const withCode = (title: string, reason: string | null, code: string | null, options?: ExternalToast) => {
  // The server puts its code in the message.
  const about = code ?? /\bReference (\w+)/.exec(title)?.[1];
  return sonner.error(title, {
    description: [reason, code && `Reference ${code}.`].filter(Boolean).join(" ") || undefined,
    duration: LONG,
    closeButton: true,
    ...(about && { action: { label: "Report", onClick: () => openFeedback({ kind: "bug", code: about }) } }),
    ...options,
  });
};

/** Sonner's own. */
const USUAL = 4000;
/** One with an Undo shows how long that's there for (components/shell/toasts.css). */
const timed = (options?: ExternalToast): ExternalToast | undefined => {
  const { action, duration = USUAL } = options ?? {};
  const undoes = action && typeof action === "object" && "label" in action && action.label === "Undo";
  return undoes && Number.isFinite(duration)
    ? { ...options, className: "runs-down", style: { "--toast-ms": `${duration}ms` } as React.CSSProperties }
    : options;
};

/**
 * Sonner's toast. What needs acting on has a close button; the rest leaves by
 * itself. `failure` says what couldn't be done and why, and keeps it in
 * Settings > Problems under the code it shows. Use `error` for a message the
 * server worded, and `warning` for something to fill in.
 */
export const toast = Object.assign((message: Message, options?: ExternalToast) => sonner(message, timed(options)), sonner, {
  success: (message: Message, options?: ExternalToast) => sonner.success(message, timed(options)),
  error(message: Message, options?: ExternalToast) {
    if (typeof message !== "string") return sonner.error(message, { closeButton: true, ...options });
    // "Couldn't …" with no code: nobody has written this one down yet.
    const unfiled = /^(Couldn't|Could not|Failed|\w+ failed)\b/.test(message) && !/\bReference \w+/.test(message);
    return withCode(message, null, unfiled ? reportFromBrowser("Shown on screen", message) : null, options);
  },
  warning(message: Message, options?: ExternalToast) {
    return sonner.warning(message, { closeButton: true, ...options });
  },
  failure(err: unknown, title: string, options?: ExternalToast) {
    const { reason, code } = explain(title, err);
    return withCode(title, reason, code, options);
  },
});
