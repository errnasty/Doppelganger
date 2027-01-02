"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A book's cover, or a plain one with its name when there is none or it can't
 * be had. The name always stands beside it, so the picture itself is silent.
 */
export function Cover({ src, title, author, eager = false, small = false, className }: { src: string | null; title: string; author: string | null; eager?: boolean; /** Too narrow for words. */ small?: boolean; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span aria-hidden className={cn("relative block aspect-[2/3] w-full overflow-hidden rounded-md border border-border bg-muted", className)}>
      {src && broken !== src ? (
        // eslint-disable-next-line @next/next/no-img-element -- the app's own route, which only its owner may read
        <img
          // It can have failed before the page could hear of it.
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setBroken(src);
          }}
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setBroken(src)}
          className="h-full w-full object-cover"
        />
      ) : small ? (
        <span className="grid h-full place-items-center text-muted-foreground">
          <BookOpen className="h-4 w-4" />
        </span>
      ) : (
        <span className="flex h-full flex-col justify-between gap-2 p-2 text-foreground">
          <span className="editorial-display line-clamp-5 text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{title}</span>
          {author && <span className="line-clamp-2 text-xs text-muted-foreground">{author}</span>}
        </span>
      )}
    </span>
  );
}

export const coverOf = ({ id, cover }: { id: string; cover: string | null }) => cover && `/api/books/${id}/cover?v=${cover}`;
