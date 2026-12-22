"use client";

import { useEffect } from "react";
import { reportFromBrowser } from "@/lib/problems/browser";

/** Files errors nothing else caught, such as a button whose code failed. */
export function ProblemListener() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => void reportFromBrowser("In the browser", e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => void reportFromBrowser("In the browser", e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
