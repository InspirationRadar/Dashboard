import type { Config } from "tailwindcss";
import typography from "@tailwindcss/typography";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#111827",
        muted: "#768195",
        line: "#e9edf2",
        brand: "#e44131",
        canvas: "#f6f7f9",
      },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 2px 12px rgba(18, 30, 48, .035)" },
    },
  },
  plugins: [typography],
} satisfies Config;
