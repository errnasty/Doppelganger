"use client";

import { BrandMark } from "@/components/shell/brand-mark";
import { SymbolArt, useSymbolArt } from "@/components/symbols/symbol-art";
import { BrandName } from "@/components/shell/brand-name";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The frame of every signed-out form: the logo, a title and what the page is for. */
export function AuthCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  const symbols = useSymbolArt();
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="w-full max-w-sm">
        {/* The keyboard, or a phone on its side, leaves no room for it. */}
        <div className="mb-1 [@media(max-height:42rem)]:hidden">
          <SymbolArt art={{ kind: "logo" }} once="logo" className="h-44" />
        </div>
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <BrandMark className={cn("h-7 w-auto text-foreground", symbols && "hidden [@media(max-height:42rem)]:block")} />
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
