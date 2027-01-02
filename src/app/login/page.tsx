"use client";

import { Suspense, useState } from "react";
import { safeRedirectPath } from "@/lib/auth-redirect";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthAlert, AuthCard } from "@/components/auth/auth-card";
import { AuthField } from "@/components/auth/auth-field";
import { forgetPerson } from "@/components/shell/forget-person";
import { signInAction } from "@/lib/session/actions";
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
      const result = await signInAction({ email, password });
      if (!result.ok) throw new Error(result.error);
      await forgetPerson(result.data);
      // Switch client-side prefs (palette, fonts, model choice) to this
      // account's own scoped keys.
      const { setActiveUser } = await import("@/lib/settings");
      setActiveUser(result.data);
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
          Your account is ready, but the person who runs this app hasn&apos;t let you in yet. They can see that
          you&apos;ve asked. Once they let you in, sign in again.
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
