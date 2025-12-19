/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "primary": "#D4AF37", // Luxurious Gold
        "primary-light": "#E5C558",
        "dark": "#050505", // Deep Black
        "surface": "#121212", // Dark Gray Card
        "surface-light": "#1E1E1E", // Lighter Gray
      },
      fontFamily: {
        "display": ["Plus Jakarta Sans", "sans-serif"]
      },
      borderRadius: {
        "lg": "0.5rem",
        "xl": "0.75rem",
        "full": "9999px" 
      },
    },
  },
  plugins: [],
}
