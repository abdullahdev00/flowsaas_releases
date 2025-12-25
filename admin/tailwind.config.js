import forms from '@tailwindcss/forms';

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
                "success": "#10B981", // Emerald
                "warning": "#F59E0B", // Amber
                "danger": "#EF4444", // Red
            },
            fontFamily: {
                "display": ["Plus Jakarta Sans", "sans-serif"]
            },
            borderRadius: {
                "lg": "0.5rem",
                "xl": "0.75rem",
                "2xl": "1rem",
                "3xl": "1.5rem",
                "full": "9999px"
            },
        },
    },
    plugins: [
        forms,
    ],
}
