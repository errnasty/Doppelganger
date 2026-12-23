import type { Metadata, Viewport } from "next";
import { Crimson_Pro, DM_Sans, Lora, Source_Serif_4 } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { SettingsEffects } from "@/components/settings-effects";
import { EARLY_TAPS } from "@/lib/early-taps";
import { SwRegister } from "@/components/shell/sw-register";
import { Toaster } from "sonner";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "./globals.css";
import "./astryx-theme.css";

// next/font self-hosts these; the page's policy allows fonts from nowhere else.
// Every screen uses the first two. The others are choices in Settings, fetched
// only by someone who picks one.
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", variable: "--font-dm-sans" });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], display: "swap", variable: "--font-source-serif" });
const crimson = Crimson_Pro({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-crimson" });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-lora" });

export const metadata: Metadata = {
  title: { default: "Doppelgänger", template: "%s · Doppelgänger" },
  description: "A character sheet for your real life: your body, your mind and your money, and the skills you're working on, in one private place.",
  // White and black, by theme; ThemeIcons then follows the theme picked in the app.
  manifest: "/manifest-light.webmanifest",
  icons: {
    // SVG first (crisp at any size); PNG fallback for browsers without SVG
    // favicon support. apple-touch-icon for iOS home-screen installs.
    icon: (["light", "dark"] as const).flatMap((theme) => [
      { url: `/icons/tab-${theme}.svg`, type: "image/svg+xml", media: `(prefers-color-scheme: ${theme})` },
      { url: `/icons/tab-32-${theme}.png`, type: "image/png", sizes: "32x32", media: `(prefers-color-scheme: ${theme})` },
    ]),
    // One, without a condition: iPhones aren't documented to read it.
    apple: [{ url: "/icons/touch-180-light.png", sizes: "180x180" }],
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
    <html lang="en" suppressHydrationWarning className={`${dmSans.variable} ${sourceSerif.variable} ${crimson.variable} ${lora.variable}`}>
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
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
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
