/** @type {import('tailwindcss').Config} */
export default {
  content: ["./client/index.html", "./client/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#A3141C", dark: "#7A0E14", light: "#FBEDEC" },
        gold: { DEFAULT: "#D9A521", dark: "#A97C0E" },
        paper: "#FAF6EE",
        ink: "#1E1A17",
      },
      fontFamily: { display: ["Georgia", "'Noto Serif'", "Times New Roman", "serif"], sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
    },
  },
  plugins: [],
};
