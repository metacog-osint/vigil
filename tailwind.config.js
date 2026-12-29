/** @type {import('tailwindcss').Config} */
// Every colour class reads a variable from src/styles/tic-palette.css (scripts/build-palette.mjs), so the
// whole app follows the reader's light or dark theme. Text reads its own --t-* value, set for contrast.
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const NAMES = [
  'gray',
  'slate',
  'zinc',
  'neutral',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
]
const scale = (prefix) =>
  Object.fromEntries(
    NAMES.map((h) => [
      h,
      Object.fromEntries(STEPS.map((s) => [s, `rgb(var(--${prefix}-${h}-${s}) / <alpha-value>)`])),
    ])
  )
const token = (k) => `rgb(var(--tic-${k}-rgb) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        ...scale('p'),
        tic: Object.fromEntries(
          [
            'bg',
            'panel',
            'line',
            'ink',
            'muted',
            'accent',
            'onaccent',
            'crit',
            'warn',
            'info',
            'good',
          ].map((k) => [k, token(k)])
        ),
        // The old theme's names, kept so every page keeps working: they now mean the suite's colours
        cyber: {
          dark: 'rgb(var(--p-gray-800) / <alpha-value>)',
          darker: 'rgb(var(--p-gray-900) / <alpha-value>)',
          accent: token('accent'),
          warning: token('warn'),
          critical: token('crit'),
          info: token('info'),
        },
      },
      textColor: { ...scale('t'), white: 'rgb(var(--t-white) / <alpha-value>)' },
      fontFamily: {
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
}
