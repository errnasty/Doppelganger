"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { endSession, forgetPerson } from "./forget-person";

/**
 * Signs out: clears what this browser kept and the session, then goes to the
 * login page.
 */
export function useSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      const { detachAccount, settlePreferences } = await import("@/lib/preferences/store");
      await settlePreferences();
      // First, so that other tabs and whatever is still under way find nobody signed in.
      await endSession();
      // Forget which account's scoped prefs are active (the prefs themselves
      // stay, so signing back in restores this account's look instantly).
      detachAccount();
      await forgetPerson();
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
