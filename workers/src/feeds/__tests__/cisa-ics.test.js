import { describe, expect, it } from 'vitest'
import { parseRSSItems } from '../cisa-ics.js'

const item = (title) => `<rss><item><title>${title}</title></item></rss>`
const titleOf = (title) => parseRSSItems(item(title))[0].title

describe('CISA ICS feed text', () => {
  it('decodes entities once and drops tags', () => {
    expect(titleOf('&lt;b&gt;Siemens&lt;/b&gt; R&amp;D &quot;S7&quot;')).toBe('Siemens R&D "S7"')
    expect(titleOf('Versions &amp;lt; 4.2')).toBe('Versions &lt; 4.2')
  })

  it('reads CDATA', () => {
    expect(titleOf('<![CDATA[Schneider <i>EcoStruxure</i>]]>')).toBe('Schneider EcoStruxure')
  })

  it('leaves no tag behind when tags are nested in each other', () => {
    expect(titleOf('&lt;scr&lt;b&gt;ipt&gt;x')).not.toMatch(/<\w/)
  })
})
