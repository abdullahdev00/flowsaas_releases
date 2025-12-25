/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "primary": "var(--primary)",
        "primary-light": "var(--primary-light)",
        "dark": "var(--dark)",
        "darker": "var(--darker)",
        "surface": "var(--surface)",
        "surface-light": "var(--surface-light)",
        "accent": "var(--accent)",
        "success": "var(--success)",
        "danger": "var(--danger)",
        "warning": "var(--warning)",
        "main": "var(--text-main)",
        "body": "var(--text-body)",
        "muted": "var(--text-muted)",
        "skeleton": "var(--skeleton)",
        "skeleton-highlight": "var(--skeleton-highlight)",
      },
      fontFamily: {
        "display": ["Plus Jakarta Sans", "sans-serif"]
      },
      borderRadius: {
        "lg": "0.5rem",
        "xl": "0.75rem",
        "full": "9999px"
      },
      animation: {
        "skeleton-pulse": "skeleton-pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
}
