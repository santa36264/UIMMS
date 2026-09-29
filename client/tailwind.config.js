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
      },
      animation: {
        'fade-rise': 'fade-rise 0.35s ease-out both',
        'seal-in': 'seal-in 0.45s ease-out both',
      },
    },
  },
  plugins: [],
};
