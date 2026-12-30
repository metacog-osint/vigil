// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { decodeEntities, stripHtml } from '../../../scripts/lib/text.mjs'
import { csvDate, parseCsv } from '../../../scripts/lib/csv.mjs'

describe('plain text from HTML', () => {
  it('decodes each entity once', () => {
    expect(decodeEntities('A &amp; B &lt;c&gt;&nbsp;d')).toBe('A & B <c> d')
    expect(decodeEntities('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;')
  })

  it('drops tags, and style and script blocks however they are closed', () => {
    const html = '<style>p{}</style ><p>Daily <b>digest</b></p><script>x()</script\n>'
    expect(stripHtml(html)).toBe('Daily digest')
  })

  it('leaves no tag behind when tags are nested in each other', () => {
    expect(stripHtml('a<scr<script>x</script>ipt>b')).not.toMatch(/<script/i)
  })
})

describe('CSV', () => {
  it('reads quoted commas, quotes and line breaks, and leaves out empty cells', () => {
    const text =
      '\uFEFFslug,actor,description\r\na1,"X, Inc.","said ""no""\nthen left"\r\na2,,plain\r\n\r\n'
    expect(parseCsv(text)).toEqual([
      { slug: 'a1', actor: 'X, Inc.', description: 'said "no"\nthen left' },
      { slug: 'a2', description: 'plain' },
    ])
  })

  it('refuses a file cut off inside a quoted field', () => {
    expect(() => parseCsv('a\n"cut')).toThrow(/quoted field/)
  })

  it('reads ISO dates and the dates Excel writes', () => {
    expect(['2024-03-05', '3/5/2024', '12/31/2024 0:00', '', undefined].map(csvDate)).toEqual([
      '2024-03-05',
      '2024-03-05',
      '2024-12-31',
      null,
      null,
    ])
  })
})
