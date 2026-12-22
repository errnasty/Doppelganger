import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    fontFamily: {
      serif: ["Georgia", '"Times New Roman"', "serif"],
      sans: ["ui-sans-serif", "system-ui", "Inter", "sans-serif"],
      mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        brand: {
          DEFAULT: "hsl(var(--brand))",
          foreground: "hsl(var(--brand-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      // Astryx's corners: 12px for boxes, 10px for controls, 6px inside them.
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 6px)",
        DEFAULT: "calc(var(--radius) - 6px)",
      },
      // The same curve Astryx uses, so both halves of the app settle alike.
      transitionTimingFunction: { settle: "cubic-bezier(0.24, 1, 0.4, 1)" },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "page-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "none" },
        },
        // Directional variants for mobile bottom-tab switches: the new page
        // slides in from the side the user is heading toward.
        "page-in-left": {
          from: { opacity: "0", transform: "translateX(24px)" },
          to: { opacity: "1", transform: "none" },
        },
        "page-in-right": {
          from: { opacity: "0", transform: "translateX(-24px)" },
          to: { opacity: "1", transform: "none" },
        },
        // Only `from`: the bar lands on whatever value it was given.
        meter: { from: { transform: "translateX(-100%)" } },
        "grow-x": { from: { transform: "scaleX(0)" } },
        "grow-y": { from: { transform: "scaleY(0)" } },
        appear: { from: { opacity: "0" } },
        pop: { from: { opacity: "0", transform: "scale(0.8)" } },
        "route-progress": {
          "0%": { transform: "translateX(-100%)" },
          "50%": { transform: "translateX(20%)" },
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "page-in": "page-in 0.15s ease-out",
        "page-in-left": "page-in-left 0.2s cubic-bezier(0.24, 1, 0.4, 1)",
        "page-in-right": "page-in-right 0.2s cubic-bezier(0.24, 1, 0.4, 1)",
        meter: "meter 0.5s cubic-bezier(0.24, 1, 0.4, 1)",
        "grow-x": "grow-x 0.5s cubic-bezier(0.24, 1, 0.4, 1)",
        "grow-y": "grow-y 0.4s cubic-bezier(0.24, 1, 0.4, 1)",
        appear: "appear 0.15s ease-out",
        pop: "pop 0.18s cubic-bezier(0.24, 1, 0.4, 1)",
        "route-progress": "route-progress 1s ease-in-out infinite, appear 0.15s ease-out 0.12s backwards",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
