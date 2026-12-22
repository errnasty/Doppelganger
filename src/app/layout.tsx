import type { Metadata, Viewport } from "next";
import { Crimson_Pro, DM_Sans, Lora } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { SettingsEffects } from "@/components/settings-effects";
import { EARLY_TAPS } from "@/lib/early-taps";
import { SwRegister } from "@/components/shell/sw-register";
import { Toaster } from "sonner";
import "./layers.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "./globals.css";
import "./astryx-theme.css";

// Optional body fonts (default stays Georgia/system). next/font self-hosts them
// and exposes CSS variables the Settings font picker switches between.
const crimson = Crimson_Pro({ subsets: ["latin"], display: "swap", variable: "--font-crimson" });
const lora = Lora({ subsets: ["latin"], display: "swap", variable: "--font-lora" });
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", variable: "--font-dm-sans" });

export const metadata: Metadata = {
  title: { default: "Doppelgänger", template: "%s · Doppelgänger" },
  description: "A character sheet for your real life: your body, your mind and your money, and the skills you're working on, in one private place.",
  manifest: "/manifest.webmanifest",
  icons: {
    // SVG first (crisp at any size); PNG fallback for browsers without SVG
    // favicon support. apple-touch-icon for iOS home-screen installs.
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  // Allow pinch-zoom (a11y); cover so env(safe-area-inset-*) resolves on notch
  // devices for the fixed mobile top/bottom bars.
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${crimson.variable} ${lora.variable} ${dmSans.variable}`}>
      <body className="theme-transition">
        {/* Set the colour palette before first paint so switching away from the
            default (parchment) doesn't flash. Mirrors next-themes' own anti-FOUC
            script; safe under suppressHydrationWarning since React doesn't own
            the data-palette attribute. Tries the signed-in account's scoped key
            first (see scopedKey in lib/settings), then the legacy shared key. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var h=localStorage.getItem('app.activeUser.v1');var p=(h&&localStorage.getItem('app.palette.v1.u_'+h))||localStorage.getItem('app.palette.v1');if(p)document.documentElement.setAttribute('data-palette',p);}catch(e){}",
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: EARLY_TAPS }} />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          <SettingsEffects />
          <SwRegister />
          {children}
          {/* On a phone, clear of the tab bar. */}
          <Toaster richColors closeButton position="bottom-right" mobileOffset={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom))" }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
