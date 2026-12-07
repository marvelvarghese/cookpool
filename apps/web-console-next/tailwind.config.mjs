/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  // Hover styles only where there is a pointer that hovers (Cookpool SM-15): on a
  // touch screen a tapped button kept its hover tint, so a choice looked picked
  // after another was (the phone audit's broken list, item 7).
  future: { hoverOnlyWhenSupported: true },
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: { "2xl": "1400px" },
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
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        // Cookpool's own roles (CP-5; the revamp's values and new roles, RV-2).
        // The variables exist only under the `.cookpool` wrapper (globals.css),
        // so these never paint the admin console.
        cp: {
          card: "hsl(var(--cp-card) / <alpha-value>)",
          line: "hsl(var(--cp-line) / <alpha-value>)",
          "accent-text": "hsl(var(--cp-accent-text) / <alpha-value>)",
          "accent-tint": "hsl(var(--cp-accent-tint) / <alpha-value>)",
          "on-accent": "hsl(var(--cp-on-accent) / <alpha-value>)",
          "nav-bg": "hsl(var(--cp-nav-bg) / <alpha-value>)",
          "nav-ink": "hsl(var(--cp-nav-ink) / <alpha-value>)",
          cook: "hsl(var(--cp-cook) / <alpha-value>)",
          "on-cook": "hsl(var(--cp-on-cook) / <alpha-value>)",
          "cook-bg": "hsl(var(--cp-cook-bg) / <alpha-value>)",
          "cook-ink": "hsl(var(--cp-cook-ink) / <alpha-value>)",
          "owe-tint": "hsl(var(--cp-owe-tint) / <alpha-value>)",
          "herb-tint": "hsl(var(--cp-herb-tint))",
          tomato: "hsl(var(--cp-tomato))",
          "tomato-tint": "hsl(var(--cp-tomato-tint))",
          owed: "hsl(var(--cp-owed))",
          "owed-tint": "hsl(var(--cp-owed-tint))",
          owe: "hsl(var(--cp-owe))",
          soon: "hsl(var(--cp-soon))",
          "soon-tint": "hsl(var(--cp-soon-tint))",
          expired: "hsl(var(--cp-expired))",
          "expired-tint": "hsl(var(--cp-expired-tint))",
          // A group's tile tints beside green, blue and amber (RV-19, GroupAvatar).
          purple: "hsl(var(--cp-purple))",
          "purple-tint": "hsl(var(--cp-purple-tint))",
          teal: "hsl(var(--cp-teal))",
          "teal-tint": "hsl(var(--cp-teal-tint))",
          slate: "hsl(var(--cp-slate))",
          "slate-tint": "hsl(var(--cp-slate-tint))",
        },
      },
      // The kitchen card's soft shadow (none in dark) and the floating tab bar's (RV-2).
      boxShadow: {
        "cp-card": "var(--cp-shadow-card)",
        "cp-nav": "var(--cp-shadow-nav)",
      },
      borderRadius: {
        // The kitchen card (RV-2, design §3).
        "cp-card": "22px",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["var(--font-manrope)", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        display: ["var(--font-jakarta)", "var(--font-manrope)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        // The Clay Kitchen look: Manrope body, Plus Jakarta Sans display.
        ks: ["var(--font-manrope)", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        "ks-display": ["var(--font-jakarta)", "var(--font-manrope)", "sans-serif"],
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "fade-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
        // Dialog enter/exit. The centering `translate(-50%, -50%)` is baked in
        // so the scale animation never clobbers it — otherwise the dialog
        // animates from an off-center position and snaps to center.
        "dialog-in": {
          from: { opacity: "0", transform: "translate(-50%, -50%) scale(0.96)" },
          to: { opacity: "1", transform: "translate(-50%, -50%) scale(1)" },
        },
        "dialog-out": {
          from: { opacity: "1", transform: "translate(-50%, -50%) scale(1)" },
          to: { opacity: "0", transform: "translate(-50%, -50%) scale(0.96)" },
        },
        "slide-in-left": {
          from: { transform: "translateX(-100%)" },
          to: { transform: "translateX(0)" },
        },
        "slide-out-left": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-100%)" },
        },
        "slide-in-right": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        "slide-out-right": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(100%)" },
        },
        "slide-in-bottom": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        "slide-out-bottom": {
          from: { transform: "translateY(0)" },
          to: { transform: "translateY(100%)" },
        },
        "pop-in": {
          from: { opacity: "0", transform: "translateY(4px) scale(0.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "pop-out": {
          from: { opacity: "1", transform: "translateY(0) scale(1)" },
          to: { opacity: "0", transform: "translateY(4px) scale(0.98)" },
        },
        // Subtle directional swap for the sidebar nav (product <-> settings).
        "sidebar-in-right": {
          from: { opacity: "0", transform: "translateX(10px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "sidebar-in-left": {
          from: { opacity: "0", transform: "translateX(-10px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        // iOS-style easing for sheets so the panel decelerates naturally.
        "fade-in": "fade-in 150ms ease-out",
        "fade-out": "fade-out 150ms ease-in",
        "dialog-in": "dialog-in 180ms cubic-bezier(0.32, 0.72, 0, 1)",
        "dialog-out": "dialog-out 140ms ease-in",
        "slide-in-left": "slide-in-left 280ms cubic-bezier(0.32, 0.72, 0, 1)",
        "slide-out-left": "slide-out-left 220ms cubic-bezier(0.32, 0.72, 0, 1)",
        "slide-in-right": "slide-in-right 280ms cubic-bezier(0.32, 0.72, 0, 1)",
        "slide-out-right": "slide-out-right 220ms cubic-bezier(0.32, 0.72, 0, 1)",
        "slide-in-bottom": "slide-in-bottom 300ms cubic-bezier(0.32, 0.72, 0, 1)",
        "slide-out-bottom": "slide-out-bottom 220ms cubic-bezier(0.32, 0.72, 0, 1)",
        "pop-in": "pop-in 140ms ease-out",
        "pop-out": "pop-out 110ms ease-in",
        "sidebar-in-right": "sidebar-in-right 220ms cubic-bezier(0.32, 0.72, 0, 1)",
        "sidebar-in-left": "sidebar-in-left 220ms cubic-bezier(0.32, 0.72, 0, 1)",
        shimmer: "shimmer 1.6s linear infinite",
      },
    },
  },
  plugins: [
    // KC-9: the new look's dark — the phone's, unless You's Appearance pins Light; or pinned Dark.
    ({ addVariant }) =>
      addVariant("cp-dark", ['@media (prefers-color-scheme: dark) { html:not([data-look="light"]) .cookpool-new & }', 'html[data-look="dark"] .cookpool-new &']),
    // KS-2: the Shared Kitchen look's dark (the prototype's `dark:`), driven by the same Appearance
    // setting (lib/look.ts: the phone's, or pinned via html[data-look]) under any `.cookpool` tree,
    // so it never collides with the admin console's next-themes `.dark`.
    ({ addVariant }) =>
      addVariant("ks-dark", ['@media (prefers-color-scheme: dark) { html:not([data-look="light"]) .cookpool & }', 'html[data-look="dark"] .cookpool &']),
  ],
};
