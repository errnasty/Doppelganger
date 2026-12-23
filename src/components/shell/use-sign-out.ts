"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { forgetKept } from "@/lib/ui/kept";

/**
 * Signs out on this device: clears the offline mirror and the Supabase
 * session, then goes to the login page.
 */
export function useSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      const [{ createSupabaseBrowserClient }, { clearOfflineMirror }] = await Promise.all([
        import("@/lib/supabase/client"),
        import("@/modules/mind/lib/offline/db"),
      ]);
      await clearOfflineMirror();
      forgetKept();
      // Whole pages kept for offline (public/sw.js) are this person's too.
      for (const name of (await globalThis.caches?.keys()) ?? []) if (name.startsWith("sb-pages-")) await caches.delete(name);
      // Forget which account's scoped prefs are active (the prefs themselves
      // stay, so signing back in restores this account's look instantly).
      const { detachAccount } = await import("@/lib/preferences/store");
      detachAccount();
      await createSupabaseBrowserClient().auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch (err) {
      toast.failure(err, "Couldn't sign out");
    } finally {
      setBusy(false);
    }
  }

  return { signOut, busy };
}
