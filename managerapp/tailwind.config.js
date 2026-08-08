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
                "primary": "var(--primary)",
                "primary-light": "var(--primary-light)",
                "primary-dark": "var(--primary-dark)",
                "dark": "var(--dark)",
                "surface": "var(--surface)",
                "surface-light": "var(--surface-light)",
                "surface-lighter": "var(--surface-lighter)",
                "text-main": "var(--text-main)",
                "text-body": "var(--text-body)",
                "text-muted": "var(--text-muted)",
                "border-subtle": "var(--border-subtle)",
                "success": "var(--success)",
                "warning": "var(--warning)",
                "danger": "var(--danger)",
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
            borderColor: {
                DEFAULT: "var(--border-subtle)",
            },
        },
    },
    plugins: [
        forms,
    ],
}
