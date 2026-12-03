import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

// tic-nav.js mounts the house bar after a skip link only when the link opens <body>
describe('index.html', () => {
  it('opens <body> with the skip link', () => {
    const html = readFileSync('index.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const first = doc.body.firstElementChild
    expect(first.tagName).toBe('A')
    expect(first.getAttribute('href')).toBe('#main-content')
    expect(first.className.startsWith('skip')).toBe(true)
  })
})
