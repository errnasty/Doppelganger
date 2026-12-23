"use client";

import { useEffect } from "react";
import { reportFromBrowser } from "@/lib/problems/browser";
import { isConnectionLost } from "@/lib/ui/severed";

/** Files errors nothing else caught, such as a button whose code failed. */
export function ProblemListener() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => void reportFromBrowser("In the browser", e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => {
      // Something in the background lost its connection, or the page was left first. Nothing broke.
      if (isConnectionLost(e.reason)) return e.preventDefault();
      reportFromBrowser("In the browser", e.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
