/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: "#080A0F",
        surface: {
          DEFAULT: "#0D1119",
          raised: "#121726",
          border: "rgba(148, 163, 184, 0.12)",
        },
        glass: "rgba(148, 163, 184, 0.05)",
        indigo: {
          DEFAULT: "#6366F1",
          soft: "#818CF8",
        },
        violet: {
          DEFAULT: "#A855F7",
        },
        cyan: {
          DEFAULT: "#22D3EE",
          muted: "#3FB8D4",
        },
        emerald: {
          DEFAULT: "#34D399",
        },
        amber: {
          DEFAULT: "#F59E0B",
        },
        ink: {
          DEFAULT: "#F1F5F9",
          muted: "#8B93A7",
          faint: "#5B6478",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        xl2: "20px",
        xl3: "28px",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(99, 102, 241, 0.25), 0 8px 40px -8px rgba(99, 102, 241, 0.35)",
        card: "0 4px 24px -8px rgba(0,0,0,0.5)",
      },
      backgroundImage: {
        "grid-fade":
          "radial-gradient(circle at 20% 0%, rgba(99,102,241,0.16), transparent 45%), radial-gradient(circle at 80% 10%, rgba(34,211,238,0.10), transparent 40%)",
      },
      keyframes: {
        pulseGlow: {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.08)" },
        },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        cursorPing: {
          "0%": { transform: "scale(0.6)", opacity: "0.9" },
          "80%": { transform: "scale(2.2)", opacity: "0" },
          "100%": { transform: "scale(2.2)", opacity: "0" },
        },
      },
      animation: {
        "pulse-glow": "pulseGlow 2.4s ease-in-out infinite",
        "float-slow": "floatSlow 6s ease-in-out infinite",
        "cursor-ping": "cursorPing 1.6s cubic-bezier(0,0,0.2,1) infinite",
      },
    },
  },
  plugins: [],
};
