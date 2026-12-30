/** Plain text from HTML, for email text parts and stored summaries. */

/** Decode the common entities. `&amp;` goes last, so `&amp;lt;` gives `&lt;` and not `<`. */
export function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** Remove style and script blocks, then every tag, until nothing more changes. */
export function stripHtml(html) {
  let text = html
  let before
  do {
    before = text
    text = text
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '')
  } while (text !== before)
  return text.replace(/\s+/g, ' ').trim()
}
