"use client";

import { useEffect, useState } from "react";
import { reportFromBrowser } from "@/lib/problems/browser";

/**
 * Last-resort boundary for errors thrown in the root layout itself. Must render
 * its own <html>/<body> because it replaces the entire document. Kept free of
 * the app's components so it works even if app providers are the thing that failed.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [code, setCode] = useState(error.digest ?? null);
  useEffect(() => {
    console.error("Global error:", error);
    setCode(reportFromBrowser("Opening the app", error) ?? error.digest ?? null);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "Georgia, 'Times New Roman', serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          background: "#000000",
          color: "#e5e5e5",
        }}
      >
        <div style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 16 }}>
            The app failed to load. Reloading usually fixes it.
          </p>
          {code && <p style={{ fontSize: 12, opacity: 0.7, marginBottom: 16 }}>Reference {code}</p>}
          <button
            onClick={reset}
            style={{
              padding: "8px 16px",
              borderRadius: 6,
              border: "1px solid #333",
              background: "#1a1a1a",
              color: "#e5e5e5",
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
