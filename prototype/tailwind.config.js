/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'Segoe UI Variable Text',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: ['Cascadia Mono', 'Consolas', 'ui-monospace', 'monospace'],
      },
      colors: {
        brand: {
          50: '#eef8f5',
          100: '#d5efe7',
          200: '#abdfd0',
          300: '#77c9b3',
          400: '#44ab93',
          500: '#2a917c',
          600: '#1f7565',
          700: '#1c5e52',
          800: '#1a4b43',
          900: '#173e38',
          950: '#0c2621',
        },
        ink: {
          900: '#0d1917',
          800: '#13231f',
          700: '#1b302b',
        },
        gold: {
          50: '#fdf8ec',
          100: '#f9eed2',
          200: '#f1dca6',
          300: '#e6c473',
          400: '#d9b25f',
          500: '#c99a3c',
          600: '#a97d2b',
          700: '#8a6422',
          800: '#6e4f1c',
          900: '#573e17',
        },
        canvas: '#f3f5f4',
        line: '#e3e8e6',
      },
      boxShadow: {
        card: '0 1px 2px rgba(13,25,23,.04), 0 1px 3px rgba(13,25,23,.06)',
        float: '0 12px 32px -8px rgba(13,25,23,.22), 0 2px 6px rgba(13,25,23,.06)',
        panel: '0 -8px 28px -12px rgba(13,25,23,.18)',
      },
      borderRadius: { xl2: '0.875rem' },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-up': {
          from: { opacity: 0, transform: 'translateY(8px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
        'slide-in-right': {
          from: { opacity: 0, transform: 'translateX(16px)' },
          to: { opacity: 1, transform: 'translateX(0)' },
        },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in .18s ease-out',
        'slide-up': 'slide-up .2s ease-out',
        'slide-in-right': 'slide-in-right .22s ease-out',
        shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
}
