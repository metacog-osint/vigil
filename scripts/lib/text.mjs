/** Plain text from HTML, for email text parts and stored summaries. */

/** Decode the common entities. `&amp;` goes last, so `&amp;lt;` gives `&lt;` and not `<`. */
export function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** The text of an HTML string: every tag goes, and so does all that a style or script block holds. */
export function stripHtml(html) {
  const lower = html.toLowerCase()
  let text = ''
  let at = 0
  while (at < html.length) {
    const open = html.indexOf('<', at)
    const close = open < 0 ? -1 : html.indexOf('>', open)
    if (close < 0) {
      text += html.slice(at)
      break
    }
    text += html.slice(at, open)
    at = close + 1
    const block = /^(style|script)\b/.exec(lower.slice(open + 1, close))?.[1]
    if (block) {
      const end = lower.indexOf(`</${block}`, at)
      const endClose = end < 0 ? -1 : html.indexOf('>', end)
      at = endClose < 0 ? html.length : endClose + 1
    }
  }
  return text.replace(/\s+/g, ' ').trim()
}
