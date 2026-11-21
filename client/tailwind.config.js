/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Deep academic blue drawn from the university seal in /logo.png.
        brand: {
          50: '#eef4fb',
          100: '#d8e6f5',
          200: '#b3cdea',
          300: '#82abd9',
          400: '#4d82c2',
          500: '#2a5fa6',
          600: '#1e4a86',
          700: '#193c6b',
          800: '#163258',
          900: '#132845',
          950: '#0b1729',
        },
        // Gold accent from the same seal, used for rules and highlights.
        gold: {
          50: '#fdf8e7',
          100: '#faf0c8',
          200: '#f4de93',
          300: '#eec75c',
          400: '#e7ab33',
          500: '#d18d1c',
          600: '#b06e17',
          700: '#8c5118',
          800: '#733f19',
          900: '#603418',
        },
        // Semantic aliases. Kept separate from brand/gold so intent is explicit
        // in components; the underlying brand and slate scales remain intact.
        accent: {
          DEFAULT: '#193c6b',
          soft: '#eef4fb',
          strong: '#0b1729',
        },
        success: {
          50: '#ecfdf5',
          100: '#d1fae5',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
        warning: {
          50: '#fffbeb',
          100: '#fef3c7',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
        },
        danger: {
          50: '#fef2f2',
          100: '#fee2e2',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
        },
        info: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
        },
        // Chart-only palette. Mirrors CHART_COLORS in src/constants.js; charts
        // import the JS constants so no raw hex is scattered in chart files.
        chart: {
          brand: '#2a5fa6',
          sky: '#82abd9',
          gold: '#d18d1c',
          amber: '#eec75c',
          teal: '#0f766e',
          emerald: '#047857',
          violet: '#7c3aed',
          rose: '#be123c',
          cyan: '#0e7490',
          slate: '#64748b',
          grid: '#e2e8f0',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(19 40 69 / 0.04), 0 8px 24px -6px rgb(19 40 69 / 0.10)',
        lift: '0 2px 4px 0 rgb(19 40 69 / 0.04), 0 18px 40px -12px rgb(19 40 69 / 0.22)',
      },
      keyframes: {
        'fade-rise': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'seal-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'fade-rise': 'fade-rise 0.35s ease-out both',
        'seal-in': 'seal-in 0.45s ease-out both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
