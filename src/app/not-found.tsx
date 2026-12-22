import Link from "next/link";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
      <h1 className="text-2xl font-semibold">Nothing here</h1>
      <p className="text-muted-foreground">This page doesn&apos;t exist.</p>
      <Link href="/" className="rounded-md bg-foreground px-4 py-2 text-background">
        Go to Doppelgänger
      </Link>
    </main>
  );
}
