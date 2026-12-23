import { BrandMark } from "@/components/shell/brand-mark";
import { BrandName } from "@/components/shell/brand-name";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The frame of every signed-out form: the logo, a title and what the page is for. */
export function AuthCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <BrandMark className="h-7 w-auto text-foreground" />
          <BrandName className="h-7" />
        </div>
        <Card className="w-full">
          <CardHeader>
            <CardTitle as="h1" className="editorial-display text-2xl">
              {title}
            </CardTitle>
            <CardDescription>{text}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </main>
  );
}

/** What went wrong with the whole form, above it. */
export function AuthAlert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mb-4 rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}
