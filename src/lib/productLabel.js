/**
 * A vulnerability's vendor and product as one name.
 *
 * CISA often repeats the vendor in the product field ("ServiceNow",
 * "ServiceNow AI Platform"), so the vendor is added only when the product does
 * not already start with it as a whole word. Used by the home page and by the
 * public feeds in api/_lib.
 */
export function productLabel({ vendor, product } = {}) {
  const v = String(vendor || '').trim()
  const p = String(product || '').trim()
  if (!v) return p
  const start = p.toLowerCase()
  const repeats = start === v.toLowerCase() || start.startsWith(`${v.toLowerCase()} `)
  return repeats ? p : `${v} ${p}`.trim()
}
