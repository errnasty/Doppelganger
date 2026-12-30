import type { Kind } from "./db";

export type FeedbackAbout = { kind: Kind; /** The problem it's about, by its reference. */ code?: string };

/** Opens the form over whatever screen someone is on (components/shell/feedback-form.tsx). */
export const openFeedback = (about: FeedbackAbout) => window.dispatchEvent(new CustomEvent("open-feedback", { detail: about }));
