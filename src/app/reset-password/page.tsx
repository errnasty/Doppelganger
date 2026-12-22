import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { getApiUser } from "@/lib/auth";
import { ResetForm } from "./reset-form";

/**
 * Reached from the emailed link, which /auth/callback turns into a session.
 * Without one a new password can't be saved, so the form isn't offered.
 */
export default async function ResetPasswordPage() {
  const { user } = await getApiUser();
  if (user) return <ResetForm />;
  return (
    <AuthCard title="This link doesn't work" text="It has expired or was already used.">
      <Button asChild className="w-full">
        <Link href="/forgot-password">Get a new link</Link>
      </Button>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
