/**
 * The theme's colours: the committed stylesheet is what the generator writes, and every text colour reads
 * at 4.5:1 or more on the panel and the grey card of its theme.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { css, palette, contrast, GREY } from '../../../scripts/build-palette.mjs'

describe('theme palette', () => {
  it('matches the generator (run node scripts/build-palette.mjs after changing it)', () => {
    const file = readFileSync(resolve(process.cwd(), 'src/styles/tic-palette.css'), 'utf8')
    expect(file.replace(/\r\n/g, '\n')).toBe(css())
  })

  it('gives every text colour 4.5:1 on its theme panel and card', () => {
    const pal = palette()
    for (const theme of ['light', 'dark']) {
      for (const [name, value] of Object.entries(pal[theme].t)) {
        for (const surface of [GREY[theme][800], GREY[theme][700]]) {
          expect(contrast(value, surface), `${theme} ${name} on ${surface}`).toBeGreaterThanOrEqual(
            4.5
          )
        }
      }
    }
  })
})
