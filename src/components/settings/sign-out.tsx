"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useSignOut } from "@/components/shell/use-sign-out";

export function SignOut() {
  const { signOut, busy } = useSignOut();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Session</CardTitle>
        <CardDescription>
          Sign out of Doppelgänger on this device. Your data stays safely on the server — sign back in
          anytime to pick up where you left off.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={signOut} disabled={busy}>
          <LogOut className="h-4 w-4" />
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      </CardContent>
    </Card>
  );
}
