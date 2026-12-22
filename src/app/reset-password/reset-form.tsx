"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert, AuthCard } from "@/components/auth/auth-card";
import { AuthField } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";
import { authProblem, confirmError, focusFirst, passwordError } from "@/lib/auth-errors";
import { toast } from "@/lib/toast";

/** Sets a new password in the session that the emailed link opened, so the old one isn't asked for. */
export function ResetForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = { password: passwordError(password), confirm: confirmError(password, confirm) };
    setErrors(found);
    setProblem(null);
    if (focusFirst(found)) return;
    setSubmitting(true);
    try {
      // supabase-js loads at submit time — it's most of this page's JS.
      const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Password updated. You're signed in.");
      router.replace("/");
      router.refresh();
    } catch (err) {
      setProblem(authProblem("Updating the password", err).text);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Set a new password" text="You'll be signed in once it's saved.">
      {problem && <AuthAlert>{problem}</AuthAlert>}
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          placeholder="At least 8 characters"
        />
        <AuthField
          id="confirm"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={setConfirm}
          error={errors.confirm}
        />
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Updating…" : "Update password"}
        </Button>
      </form>
    </AuthCard>
  );
}
