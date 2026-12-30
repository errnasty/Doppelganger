import { forgetKept } from "@/lib/ui/kept";

/**
 * Drops what this browser kept of whoever used it last: on the way out, and
 * before anyone signs in, since a session can also end by itself.
 */
export async function forgetPerson(): Promise<void> {
  forgetKept();
  // Whole pages kept for offline (public/sw.js).
  for (const name of (await globalThis.caches?.keys().catch(() => [])) ?? []) if (name.startsWith("sb-pages-")) await caches.delete(name);
  // Loaded when needed: it brings a database library with it.
  const { clearOfflineMirror } = await import("@/modules/mind/lib/offline/db");
  await clearOfflineMirror();
}

/** Ends the session itself. Throws when the app can't be reached, as they'd still be signed in. */
export async function endSession(): Promise<void> {
  const res = await fetch("/auth/signout", { method: "POST" });
  if (!res.ok) throw new Error("The app didn't answer. Try again.");
}
