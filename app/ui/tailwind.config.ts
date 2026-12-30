import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      keyframes: {
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.95) translateY(6px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "typing-dot": {
          "0%, 80%, 100%": { transform: "scale(0.65)", opacity: "0.4" },
          "40%": { transform: "scale(1.1)", opacity: "1" },
        },
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "fly-across": {
          "0%": { transform: "translateX(-10%) translateY(6px) rotate(-6deg)", opacity: "0" },
          "15%": { opacity: "1" },
          "50%": { transform: "translateX(45%) translateY(-8px) rotate(0deg)", opacity: "1" },
          "85%": { opacity: "1" },
          "100%": { transform: "translateX(100%) translateY(6px) rotate(6deg)", opacity: "0" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "0.95", transform: "scale(1.06)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.4s ease-out both",
        "pop-in": "pop-in 0.28s cubic-bezier(0.16, 1, 0.3, 1) both",
        "float-slow": "float-slow 3.2s ease-in-out infinite",
        "typing-dot": "typing-dot 1.2s ease-in-out infinite",
        marquee: "marquee 26s linear infinite",
        "fly-across": "fly-across 6s ease-in-out infinite",
        "pulse-glow": "pulse-glow 4.5s ease-in-out infinite",
        shimmer: "shimmer 2.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
