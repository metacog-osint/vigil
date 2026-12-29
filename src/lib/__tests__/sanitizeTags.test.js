/**
 * The sanitizer keeps only its own tag list (no DOMPurify profile, which would replace the list).
 */
import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '../sanitize.js'

describe('sanitizeHtml', () => {
  it('keeps only the listed tags', () => {
    const out = sanitizeHtml('<p>ok</p><img src="x"><svg><circle/></svg>')
    expect(out).toContain('<p>ok</p>')
    expect(out).not.toMatch(/<img|<svg/)
  })
})
