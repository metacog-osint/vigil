import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SECTION_DESCRIPTIONS, SITE, sectionHtml } from '../../../scripts/lib/sectionPages.mjs'
import { notFoundHtml } from '../../../scripts/lib/notFoundPage.mjs'
import { PUBLIC_TITLES } from '../routeTitles'

const index = readFileSync('index.html', 'utf8')
const read = (html) => new DOMParser().parseFromString(html, 'text/html')
const meta = (doc, name) =>
  doc.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.getAttribute('content')
const canonical = (doc) => doc.querySelector('link[rel="canonical"]')?.getAttribute('href')

describe('page heads', () => {
  it('give the home page a title, description, address and preview image', () => {
    const doc = read(index)
    expect(doc.title).toBe(PUBLIC_TITLES['/'])
    expect(meta(doc, 'og:title')).toBe(doc.title)
    expect(meta(doc, 'og:description')).toBe(meta(doc, 'description'))
    expect(canonical(doc)).toBe(`${SITE}/`)
    expect(meta(doc, 'og:image')).toMatch(
      /^https:\/\/vigil\.theintelligence\.company\/og-card\.png/
    )
    expect(meta(doc, 'twitter:card')).toBe('summary_large_image')
  })

  it('give every open section its own', () => {
    for (const [path, description] of Object.entries(SECTION_DESCRIPTIONS)) {
      const doc = read(sectionHtml(index, path))
      expect(doc.title).toBe(PUBLIC_TITLES[path])
      expect(meta(doc, 'description')).toBe(description)
      expect(meta(doc, 'og:description')).toBe(description)
      expect(meta(doc, 'og:url')).toBe(SITE + path)
      expect(canonical(doc)).toBe(SITE + path)
    }
  })

  it('cover every section open without an account', () => {
    const open = Object.keys(PUBLIC_TITLES).filter((p) => p !== '/' && p !== '/auth')
    expect(Object.keys(SECTION_DESCRIPTIONS).sort()).toEqual(open.sort())
  })

  it('give the 404 page no address of its own', () => {
    expect(canonical(read(notFoundHtml(index)))).toBeUndefined()
  })

  it('match the sitemap', () => {
    const listed = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)]
    const want = ['/', ...Object.keys(SECTION_DESCRIPTIONS)].map((p) => SITE + p)
    expect(listed.map((m) => m[1]).sort()).toEqual(want.sort())
  })
})
