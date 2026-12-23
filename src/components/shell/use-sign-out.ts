"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";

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
