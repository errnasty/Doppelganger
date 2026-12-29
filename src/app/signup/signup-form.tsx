"use client";

import { forgetKept } from "@/lib/ui/kept";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthAlert, AuthCard } from "@/components/auth/auth-card";
import { AuthField } from "@/components/auth/auth-field";
import { authProblem, confirmError, emailError, focusFirst, passwordError, type AuthProblem } from "@/lib/auth-errors";
import { inviteSignupAction } from "./actions";

type Rules = {
  requiresInvite: boolean;
  /** Someone has to let each newcomer in. */
  approved: boolean;
};

function SignupFormInner({ requiresInvite, approved }: Rules) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string; invite?: string }>({});
  const [problem, setProblem] = useState<AuthProblem | null>(null);
  /** Where the confirmation link went, once the account is waiting on it. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = {
      email: emailError(typed),
      password: passwordError(password),
      confirm: confirmError(password, confirm),
      invite: requiresInvite && !inviteCode.trim() ? "Enter your invite code." : undefined,
    };
    setErrors(found);
    setProblem(null);
    if (focusFirst(found)) return;
    const email = typed.trim();
    setSubmitting(true);
    try {
      // Loaded at submit time: supabase-js + dexie are ~half this page's JS
      // and are needed only once the form is actually posted.
      const [{ createSupabaseBrowserClient }, { clearOfflineMirror }] = await Promise.all([
        import("@/lib/supabase/client"),
        import("@/modules/mind/lib/offline/db"),
      ]);
      const supabase = createSupabaseBrowserClient();

      if (requiresInvite) {
        // Server-enforced: the action checks the code and creates the account
        // (pre-confirmed) with the service role, then we sign in normally.
        const result = await inviteSignupAction(email, password, inviteCode);
        if (!result.ok) throw new Error(result.error);
        const { data: signIn, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await clearOfflineMirror(); // fresh account — no stale offline mirror
        if (signIn.user) {
          const { setActiveUser } = await import("@/lib/settings");
          setActiveUser(signIn.user.id); // prefs start scoped to the new account
        }
        forgetKept();
        router.replace("/");
        router.refresh();
        return;
      }

      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;

      // With email confirmation disabled, signUp returns an active session and
      // we can go straight in. If confirmation is enabled, there's no session
      // yet — tell the user to check their email.
      if (data.session) {
        await clearOfflineMirror(); // fresh account — no stale offline mirror
        if (data.user) {
          const { setActiveUser } = await import("@/lib/settings");
          setActiveUser(data.user.id); // prefs start scoped to the new account
        }
        forgetKept();
        router.replace("/");
        router.refresh();
      } else {
        setSentTo(email);
      }
    } catch (err) {
      setProblem(authProblem("Creating the account", err));
    } finally {
      setSubmitting(false);
    }
  }

  if (sentTo) {
    return (
      <AuthCard title="Check your email" text="One step left.">
        <p className="text-sm text-muted-foreground">
          We sent a link to <span className="font-medium text-foreground">{sentTo}</span>. Open it to confirm your
          address, then sign in. If it isn&apos;t there in a few minutes, look in spam.
        </p>
        <Button asChild className="mt-4 w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create account"
      text={
        requiresInvite
          ? "You need an invite code to join."
          : approved
            ? "It takes a minute. Whoever invited you then lets you in, so your first sign-in may have to wait for them."
            : "It takes a minute. Setting up your double comes next."
      }
    >
      {problem && (
        <AuthAlert>
          {problem.text}
          {problem.kind === "taken" && (
            <>
              {" "}
              <Link href="/login" className="underline underline-offset-4">
                Sign in
              </Link>{" "}
              or{" "}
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
          value={typed}
          onChange={setTyped}
          error={errors.email}
          placeholder="you@example.com"
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          placeholder="At least 8 characters"
        />
        <AuthField
          id="confirm"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={setConfirm}
          error={errors.confirm}
        />
        {requiresInvite && (
          <AuthField
            id="invite"
            label="Invite code"
            autoComplete="off"
            value={inviteCode}
            onChange={setInviteCode}
            error={errors.invite}
          />
        )}
        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Creating…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}

export function SignupForm(rules: Rules) {
  return (
    <Suspense>
      <SignupFormInner {...rules} />
    </Suspense>
  );
}
