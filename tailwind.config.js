/** @type {import('tailwindcss').Config} */

// Banking palette: white, charcoal and one deep green accent.
// The old indigo / violet / blue / purple ramps are mapped to this palette so
// every existing screen uses the new colours without a class-by-class rewrite.
const green = {
  50: '#eef5f1',
  100: '#d8e9e0',
  200: '#b1d3c2',
  300: '#82b69f',
  400: '#4f9378',
  500: '#2f765d',
  600: '#1d5d46',
  700: '#174a38',
  800: '#133c2e',
  900: '#0f3125',
  950: '#071d16',
};

const neutral = {
  50: '#f6f6f5',
  100: '#e7e7e5',
  200: '#d1d1ce',
  300: '#b0b0ac',
  400: '#8a8a85',
  500: '#6b6b66',
  600: '#555551',
  700: '#454541',
  800: '#2f2f2c',
  900: '#1c1c1a',
  950: '#111110',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Deep green accent
        bank: green,
        indigo: green,
        emerald: green,
        blue: green,
        sky: green,
        cyan: green,
        teal: green,
        // Charcoal / warm neutral
        violet: neutral,
        purple: neutral,
        pink: neutral,
        fuchsia: neutral,
        // Legacy brand ramp (zinc)
        brand: {
          50: '#fafafa',
          100: '#f4f4f5',
          200: '#e4e4e7',
          300: '#d4d4d8',
          400: '#a1a1aa',
          500: '#71717a',
          600: '#52525b',
          700: '#3f3f46',
          800: '#27272a',
          900: '#18181b',
        },
        // Semantic states
        primary: green,
        success: {
          50: green[50],
          500: green[500],
          600: green[600],
          700: green[700],
        },
        warning: {
          50: '#fffbeb',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
        },
        danger: {
          50: '#fff1f2',
          500: '#f43f5e',
          600: '#e11d48',
          700: '#be123c',
        },
        info: {
          50: green[50],
          500: green[500],
          600: green[600],
        },
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px' }],
        'xs': ['12px', { lineHeight: '18px' }],
        'sm': ['13px', { lineHeight: '20px' }],
        'base': ['14px', { lineHeight: '22px' }],
        'lg': ['16px', { lineHeight: '24px' }],
        'xl': ['18px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '32px' }],
        '3xl': ['30px', { lineHeight: '38px' }],
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"IBM Plex Sans"', '"Inter Variable"', 'Inter', 'ui-sans-serif', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        numeric: ['"IBM Plex Sans"', '"Inter Variable"', 'Inter', 'ui-sans-serif', 'sans-serif'],
      },
      animation: {
        'page-in': 'pageIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        'card-in': 'cardIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
      keyframes: {
        pageIn: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        cardIn: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgb(9 9 11 / 0.05)',
        sm: '0 1px 2px 0 rgb(9 9 11 / 0.06)',
        md: '0 4px 10px -4px rgb(9 9 11 / 0.10)',
        lg: '0 10px 24px -12px rgb(9 9 11 / 0.18)',
        xl: '0 18px 40px -20px rgb(9 9 11 / 0.28)',
        '2xl': '0 24px 50px -24px rgb(9 9 11 / 0.35)',
      },
      borderRadius: {
        xl: '0.5rem',
        '2xl': '0.75rem',
        '3xl': '1rem',
      },
    },
  },
  plugins: [],
}
