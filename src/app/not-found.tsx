import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
      <h1 className="editorial-display text-2xl">Nothing here</h1>
      <p className="text-muted-foreground">This page doesn&apos;t exist.</p>
      <Button asChild variant="brand">
        <Link href="/">Go to Doppelgänger</Link>
      </Button>
    </main>
  );
}
