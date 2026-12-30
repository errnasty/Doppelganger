"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { FeedbackAbout } from "@/lib/feedback/open";

// Dialog code that most sessions never open. Loading it through next/dynamic
// keeps it out of the shared layout chunk every page pays for.
const FeedbackForm = dynamic(() => import("./feedback-form").then((m) => m.FeedbackForm));
const WhatsNew = dynamic(() => import("./whats-new").then((m) => m.WhatsNew));

/**
 * Mounts the feedback form the first time it's asked for, and What's New only
 * when it's needed: on an unseen changelog (decided
 * server-side, passed as props) or when its open event fires (command palette,
 * settings). A panel mounted because of that
 * event gets `initialOpen` — the event predates the lazy chunk's own listener,
 * so the mount itself is the "open" signal.
 */
export function LazyShellExtras({
  hasUnseenChangelog,
  lastSeenChangelog,
  onboardingDone,
}: {
  hasUnseenChangelog: boolean;
  lastSeenChangelog: string | null;
  onboardingDone: boolean;
}) {
  const [whatsNew, setWhatsNew] = useState<"off" | "auto" | "manual">(
    hasUnseenChangelog ? "auto" : "off",
  );
  const [feedback, setFeedback] = useState<FeedbackAbout | null>(null);

  useEffect(() => {
    // Once the panel is mounted its own listener takes over; this only handles
    // the first open, when the chunk isn't loaded yet.
    function onWhatsNew() {
      setWhatsNew((s) => (s === "off" ? "manual" : s));
    }
    const onFeedback = (e: Event) => setFeedback((was) => was ?? (e as CustomEvent<FeedbackAbout>).detail);
    window.addEventListener("open-whats-new", onWhatsNew);
    window.addEventListener("open-feedback", onFeedback);
    return () => {
      window.removeEventListener("open-feedback", onFeedback);
      window.removeEventListener("open-whats-new", onWhatsNew);
    };
  }, []);

  return (
    <>
      {feedback && <FeedbackForm first={feedback} />}
      {whatsNew !== "off" && <WhatsNew lastSeen={lastSeenChangelog} onboardingDone={onboardingDone} initialOpen={whatsNew === "manual"} />}
    </>
  );
}
