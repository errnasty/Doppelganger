"use client";

import { Suspense, useState } from "react";
import { safeRedirectPath } from "@/lib/auth-redirect";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthAlert, AuthCard } from "@/components/auth/auth-card";
import { AuthField } from "@/components/auth/auth-field";
import { forgetKept } from "@/lib/ui/kept";
import { authProblem, emailError, focusFirst, type AuthProblem } from "@/lib/auth-errors";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirectPath(searchParams.get("redirect"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = { email: emailError(email), password: password ? undefined : "Enter your password." };
    setErrors(found);
    setProblem(null);
    if (focusFirst(found)) return;
    setSubmitting(true);
    try {
      // Loaded at submit time: supabase-js + dexie are ~half this page's JS
      // and are needed only once credentials are actually posted.
      const [{ createSupabaseBrowserClient }, { clearOfflineMirror }] = await Promise.all([
        import("@/lib/supabase/client"),
        import("@/modules/mind/lib/offline/db"),
      ]);
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      // Drop any previous user's offline sidebar mirror so this session never
      // paints stale cross-account folders/tags.
      await clearOfflineMirror();
      forgetKept();
      // Switch client-side prefs (palette, fonts, model choice) to this
      // account's own scoped keys.
      if (data.user) {
        const { setActiveUser } = await import("@/lib/settings");
        setActiveUser(data.user.id);
      }
      router.replace(redirectTo);
      router.refresh();
    } catch (err) {
      setProblem(authProblem("Signing in", err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Sign in" text="Welcome back.">
      {searchParams.get("error") === "auth_callback_failed" && !problem && (
        <AuthAlert>
          That link has expired or was already used.{" "}
          <Link href="/forgot-password" className="underline underline-offset-4">
            Get a new one
          </Link>
        </AuthAlert>
      )}
      {searchParams.get("error") === "not_invited" && !problem && (
        <AuthAlert>
          Your account is ready, but the person who runs this app hasn&apos;t let your email in yet. Ask them to add the
          exact address you signed up with, then sign in again.
        </AuthAlert>
      )}
      {problem && (
        <AuthAlert>
          {problem.text}
          {problem.kind === "credentials" && (
            <>
              {" "}
              Try again, or{" "}
              <Link href="/forgot-password" className="underline underline-offset-4">
                reset your password
              </Link>
              .
            </>
          )}
        </AuthAlert>
      )}
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={errors.email}
          placeholder="you@example.com"
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          aside={
            <Link href="/forgot-password" className="tap-area text-xs text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          }
        />
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        No account?{" "}
        <Link href="/signup" className="font-medium text-foreground hover:underline">
          Create one
        </Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
