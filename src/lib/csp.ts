/** Tells the signed-in layout which number its scripts must carry. */
export const NONCE_HEADER = "x-nonce";

/**
 * What a page may load, as a Content-Security-Policy. No imports: next.config.ts reads it too.
 *
 * - img-src https: articles and site icons come from anywhere. Text an AI wrote
 *   never loads a picture by itself (components/ui/markdown-impl.tsx).
 * - connect-src 'self': the browser only ever talks to this app.
 * - `scripts` is what may run besides the app's own files. Signed-in pages name
 *   theirs one by one (supabase/middleware.ts). The few made at build time can't
 *   hold a number that's new on every visit, so they allow what is on them.
 */
export const contentPolicy = (scripts = "'unsafe-inline'") =>
  [
    "default-src 'self'",
    // React's development tools need eval.
    `script-src 'self' ${scripts}${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "media-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ].join("; ");
