"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthAlert, AuthCard } from "@/components/auth/auth-card";
import { AuthField } from "@/components/auth/auth-field";
import { authProblem, emailError, focusFirst } from "@/lib/auth-errors";

export default function ForgotPasswordPage() {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = emailError(typed);
    setError(found);
    setProblem(null);
    if (focusFirst({ email: found })) return;
    const email = typed.trim();
    setSubmitting(true);
    try {
      // supabase-js loads at submit time — it's most of this page's JS.
      const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
      const supabase = createSupabaseBrowserClient();
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ??
        (typeof window !== "undefined" ? window.location.origin : "");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${appUrl}/auth/callback?redirect=/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setProblem(authProblem("Sending the reset email", err).text);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Reset password" text="We'll email you a link to set a new one.">
      {problem && <AuthAlert>{problem}</AuthAlert>}
      {sent ? (
        <p role="status" className="text-sm text-muted-foreground">
          If there&apos;s an account for <span className="font-medium text-foreground">{typed.trim()}</span>, a reset
          link is on its way. Open it on this device. If it isn&apos;t there in a few minutes, look in spam.
        </p>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={typed}
            onChange={setTyped}
            error={error}
            placeholder="you@example.com"
          />
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
