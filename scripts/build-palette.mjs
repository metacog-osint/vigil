#!/usr/bin/env node
/**
 * Writes src/styles/tic-palette.css: the suite's light and dark colours, and a value for every Tailwind colour
 * class the app uses, so pages written for the old dark-only theme follow the reader's theme without editing
 * each class name.
 *
 * - Surfaces and greys come from the suite's tokens (the same values as the other program sites).
 * - Backgrounds and borders read --p-<hue>-<step>. In the light theme each step takes its mirror (a dark
 *   tint becomes a light tint), and a solid fill (steps 500 to 700) takes the first shade white text reads
 *   on at 4.5:1.
 * - Text reads --t-<hue>-<step>: the palette value, moved toward the reader's ink until it reads at 5.6:1
 *   on the theme's panel and on its grey card (step 700), the two surfaces most text sits on.
 * - The theme follows the reader's system setting; html[data-theme] (set by the theme button and
 *   public/vigil-theme.js before the page paints) overrides it.
 *
 * Run: node scripts/build-palette.mjs   (tests/palette check: src/lib/__tests__/palette.test.js)
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const tw = require('tailwindcss/colors')

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
export const GREYS = ['gray', 'slate', 'zinc', 'neutral']
export const HUES = [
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

export const TOKENS = {
  light: {
    bg: '#f6f5f1',
    panel: '#ffffff',
    line: '#d8d3c8',
    ink: '#14202e',
    muted: '#555f6d',
    accent: '#1f4fa3',
    onaccent: '#ffffff',
    crit: '#b3261e',
    warn: '#8a4b00',
    info: '#0b6285',
    good: '#1e6b3a',
  },
  dark: {
    bg: '#0f151e',
    panel: '#161e2a',
    line: '#2a3546',
    ink: '#e8ecf2',
    muted: '#9aa5b5',
    accent: '#9cc3f5',
    onaccent: '#14202e',
    crit: '#ff8a80',
    warn: '#f0b24b',
    info: '#7fd0ee',
    good: '#7fd49a',
  },
}

// The grey scale of each theme. 900 is the page, 800 a card, 700 a rule or a raised control, 100 the ink.
export const GREY = {
  light: {
    50: '#0d1620',
    100: '#14202e',
    200: '#283240',
    300: '#3b4552',
    400: '#555f6d',
    500: '#5f6773',
    600: '#a8a294',
    700: '#d8d3c8',
    800: '#ffffff',
    900: '#f6f5f1',
    950: '#efece5',
  },
  dark: {
    50: '#f4f6f9',
    100: '#e8ecf2',
    200: '#d3d9e2',
    300: '#bcc5d1',
    400: '#a3aebd',
    500: '#94a0b1',
    600: '#3d4a5e',
    700: '#2a3546',
    800: '#161e2a',
    900: '#0f151e',
    950: '#0a0f16',
  },
}

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (h) => {
  const [r, g, b] = hex2rgb(h).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
const rgb = (h) => hex2rgb(h).join(' ')

// Light theme: each step takes its mirror, so a dark tint becomes a light one.
const MIRROR = {
  50: 950,
  100: 900,
  200: 800,
  300: 700,
  400: 600,
  500: 600,
  600: 700,
  700: 700,
  800: 200,
  900: 100,
  950: 50,
}

function surfaces(theme) {
  return [GREY[theme][800], GREY[theme][700]]
}

// Text aims past 4.5:1 so it still reads when a page sets it at 80% opacity (text-red-400/80)
const TEXT_TARGET = 5.6

/** The first value along `path` that reads at TEXT_TARGET on every surface; the last one if none does. */
function readable(path, theme) {
  for (const c of path) if (surfaces(theme).every((s) => contrast(c, s) >= TEXT_TARGET)) return c
  return path[path.length - 1]
}

export function palette() {
  const out = { light: { p: {}, t: {} }, dark: { p: {}, t: {} } }
  for (const theme of ['light', 'dark']) {
    const g = GREY[theme]
    // Greys: toward the ink end of the theme's own scale
    const towardInk = [...STEPS].reverse() // 950 ... 50 in light and dark alike: 100 is the ink
    for (const h of GREYS) {
      for (const s of STEPS) {
        out[theme].p[`${h}-${s}`] = g[s]
        const path = towardInk.filter((x) => x <= s).map((x) => g[x])
        out[theme].t[`${h}-${s}`] = readable(path, theme)
      }
    }
    for (const h of HUES) {
      const c = tw[h]
      for (const s of STEPS) {
        let p
        if (theme === 'dark') p = c[s]
        else if (s >= 500 && s <= 700) {
          // a solid fill: the first shade from the mirror on that white text reads on
          p = STEPS.filter((x) => x >= MIRROR[s])
            .map((x) => c[x])
            .find((v) => contrast(v, '#ffffff') >= 4.5)
        } else p = c[MIRROR[s]]
        out[theme].p[`${h}-${s}`] = p
        // Text: light moves to darker shades, dark to lighter ones
        const start = theme === 'dark' ? s : MIRROR[s]
        const path =
          theme === 'dark'
            ? STEPS.filter((x) => x <= start)
                .reverse()
                .map((x) => c[x])
            : STEPS.filter((x) => x >= start).map((x) => c[x])
        out[theme].t[`${h}-${s}`] = readable(path, theme)
      }
    }
    out[theme].t.white = theme === 'light' ? TOKENS.light.ink : '#f4f6f9'
  }
  return out
}

const SOLIDS = [
  ...HUES.flatMap((h) => [500, 600, 700].map((s) => `bg-${h}-${s}`)),
  'bg-cyber-accent',
]

function block(theme, pal) {
  const t = TOKENS[theme]
  const lines = [`color-scheme:${theme}`]
  for (const [k, v] of Object.entries(t)) lines.push(`--${k}:${v}`, `--tic-${k}-rgb:${rgb(v)}`)
  lines.push(`--link:${t.accent}`, `--alarm:${t.crit}`)
  for (const [k, v] of Object.entries(pal.p)) lines.push(`--p-${k}:${rgb(v)}`)
  for (const [k, v] of Object.entries(pal.t)) lines.push(`--t-${k}:${rgb(v)}`)
  return lines.join(';')
}

export function css() {
  const pal = palette()
  const L = block('light', pal.light)
  const D = block('dark', pal.dark)
  const hue = SOLIDS.slice(0, -1)
    .map((c) => `[class~="${c}"]`)
    .join(',')
  const onFill = (root) => `${root} :is(.text-white,.text-black):is(${hue})`
  return `/* Generated by scripts/build-palette.mjs: do not edit by hand. Suite colours for the light and dark
   themes, and a value for every Tailwind colour class (tailwind.config.js reads them). */
:root{${L}}
:root[data-theme="dark"]{${D}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${D}}}
/* Text on a solid fill keeps a colour that reads on it: the accent's own, and white on the light theme's fills. */
:is(.text-white,.text-black)[class~="bg-cyber-accent"]{color:var(--onaccent)}
${onFill(':root[data-theme="light"]')}{color:#fff}
@media (prefers-color-scheme:light){${onFill(':root:not([data-theme])')}{color:#fff}}
`
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())
) {
  writeFileSync(new URL('../src/styles/tic-palette.css', import.meta.url), css())
  const pal = palette()
  for (const theme of ['light', 'dark']) {
    const low = Object.entries(pal[theme].t).filter(
      ([, v]) => Math.min(...surfaces(theme).map((s) => contrast(v, s))) < 4.5
    )
    console.log(
      theme,
      'text under 4.5:1 on a panel or card:',
      low.map(([k]) => k).join(', ') || 'none'
    )
  }
}
