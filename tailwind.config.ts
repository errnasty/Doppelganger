import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";
import { spacing } from "tailwindcss/defaultTheme";

/** Tailwind's space scale, drawn in or let out by the density in Settings. Widths,
 *  heights and icon sizes keep the plain scale, so nothing is squashed. */
const roomy = Object.fromEntries(
  Object.entries(spacing).map(([step, size]) => [step, size.endsWith("rem") ? `calc(${size} * var(--density))` : size]),
);

const CONTROLS = {
  "control-xs": "var(--control-xs)",
  "control-sm": "var(--control-sm)",
  "control-md": "var(--control-md)",
  "control-lg": "var(--control-lg)",
  "control-xl": "var(--control-xl)",
};

/** Room for an icon inside a field or a row. Icons keep their place at every
 *  density, so this does too. */
const BESIDE_ICON = { "icon-sm": "1.75rem", icon: "2rem", "icon-lg": "2.25rem" };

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
      sans: ["var(--app-font-ui)"],
      mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
    },
    extend: {
      padding: { ...roomy, ...BESIDE_ICON },
      margin: roomy,
      gap: roomy,
      space: roomy,
      // Buttons and fields. Astryx's take the same heights.
      height: CONTROLS,
      width: CONTROLS,
      minHeight: CONTROLS,
      // In rem, so they follow the text size, but never under what can be read.
      fontSize: {
        "2xs": "max(11px, 0.6875rem)",
        xs: ["max(11px, 0.75rem)", { lineHeight: "1rem" }],
        note: "max(11px, 0.8125rem)",
        body: "0.9375rem",
      },
      boxShadow: { sm: "var(--elevation-card)" },
      colors: {
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        info: "hsl(var(--info))",
        star: "hsl(var(--star))",
        overlay: "hsl(var(--overlay))",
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
      // Astryx's corners, and shares of the one in Settings: 12px for boxes, 10px
      // for controls and 6px inside them when it's left alone.
      borderRadius: {
        "2xl": "calc(var(--radius) * 1.3333)",
        xl: "var(--radius)",
        lg: "var(--radius)",
        md: "calc(var(--radius) * 0.8333)",
        sm: "calc(var(--radius) * 0.5)",
        DEFAULT: "calc(var(--radius) * 0.5)",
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
        focus: { from: { opacity: "0.2", filter: "blur(0.35em)" } },
        // A line drawn from its start. For paths with pathLength={1}.
        draw: { from: { strokeDasharray: "1", strokeDashoffset: "1" }, to: { strokeDasharray: "1", strokeDashoffset: "0" } },
        flip: { from: { opacity: "0.3", transform: "perspective(60rem) rotateX(-75deg)" } },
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
        "appear-late": "appear 0.15s ease-out 0.14s backwards",
        pop: "pop 0.18s cubic-bezier(0.24, 1, 0.4, 1)",
        focus: "focus 0.25s ease-out",
        draw: "draw 0.22s ease-out",
        flip: "flip 0.32s cubic-bezier(0.24, 1, 0.4, 1)",
        "route-progress": "route-progress 1s ease-in-out infinite, appear 0.15s ease-out 0.12s backwards",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
