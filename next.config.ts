import type { NextConfig } from "next";
import { contentPolicy } from "./src/lib/csp";

const nextConfig: NextConfig = {
  // Version-skew protection. Next stamps this id on asset requests and Server
  // Action calls, so when a tab left open across a deploy talks to the new
  // server it gets a clean full reload instead of a missing chunk or a
  // "Server Action was not found" error. Railway exposes RAILWAY_DEPLOYMENT_ID
  // to both the build and the runtime of the same deploy, so the two agree.
  // Absent locally, where skew cannot happen.
  ...(process.env.RAILWAY_DEPLOYMENT_ID
    ? { deploymentId: process.env.RAILWAY_DEPLOYMENT_ID }
    : {}),
  // Shown beside a problem, so it can be matched to the code that caused it.
  env: { NEXT_PUBLIC_COMMIT: (process.env.RAILWAY_GIT_COMMIT_SHA ?? "").slice(0, 7) },
  // Keep heavy native/WASM deps out of the bundler — loaded at runtime only
  // when EMBEDDINGS_PROVIDER=local actually selects them.
  serverExternalPackages: ["officeparser", "sharp"],
  experimental: {
    serverActions: {
      // Uploads are capped at 20MB by lib/upload-limits, which is
      // enforced in the action itself — this only has to be big enough not to
      // reject the body before that check can run.
      bodySizeLimit: "22mb",
    },
    // The OTHER body limit, and the one that actually bites.
    //
    // Every authenticated route goes through proxy.ts, and Next buffers at
    // most 10MB of a request body before handing it over — silently. The
    // Server Action then receives a form that stops mid-file, and busboy
    // reports "Unexpected end of form", which says nothing about size and
    // points nowhere near the cause. bodySizeLimit above does not help: it
    // governs a later stage that the truncated body never reaches.
    //
    // This capped every upload at 10MB.
    //
    // Kept equal to bodySizeLimit so there is one effective ceiling rather than
    // two that can disagree.
    proxyClientMaxBodySize: "22mb",
    // Cache the RSC payload for visited dynamic routes in the router cache so
    // navigating away and back is instant. 5 minutes for dynamic pages (like
    // /feeds and /directory), 1 hour for static ones.
    staleTimes: {
      dynamic: 300,
      static: 3600,
    },
  },
  // Auto-memoize client components (needs babel-plugin-react-compiler).
  // Replaces the hand-rolled useMemo churn in the nav components; adds some
  // build time in exchange for cheaper re-renders on folder/tag switching.
  reactCompiler: true,
  poweredByHeader: false,
  // Pictures go to the browser as they are, so this server never fetches or
  // resizes one for whoever asks.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // The app is never embedded.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // microphone stays self-allowed: Ask's voice input uses SpeechRecognition.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Content-Security-Policy", value: contentPolicy() },
          // Two years of https only, here and nowhere else on the domain.
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
        ],
      },
    ];
  },
};

export default nextConfig;
