/**
 * Leak-site text (group names, victim names) is written by the criminal groups themselves. Before it goes into a
 * public feed it is reduced to plain text: markup and control characters are removed, whitespace is collapsed and
 * the result is capped, so a consumer that renders a title without escaping it gets no HTML from Vigil.
 */
export const UNTRUSTED_TEXT_MAX = 200

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g

export function plainText(value, max = UNTRUSTED_TEXT_MAX) {
  if (value == null) return null
  let s = String(value)
    .replace(/<[^>]*>?/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return null
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + '…'
  return s
}

/** A row with the named fields reduced to plain text. */
export function withPlainText(row, fields) {
  if (!row || typeof row !== 'object') return row
  const out = { ...row }
  for (const f of fields) if (f in out) out[f] = plainText(out[f])
  return out
}
