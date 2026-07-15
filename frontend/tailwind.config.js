/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Cairo", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#eef6ff",
          100: "#d9ebff",
          200: "#bcdcff",
          300: "#8ec6ff",
          400: "#59a7ff",
          500: "#3186fa",
          600: "#1c68ef",
          700: "#1653d6",
          800: "#1845ad",
          900: "#193c88",
        },
      },
    },
  },
  plugins: [],
};
