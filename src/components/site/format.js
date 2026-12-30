// Small formatters for the open pages. Claim and listing dates are UTC calendar days (YYYY-MM-DD), shown
// as days with no time zone; times go through lib/time, which names the reader's zone.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** '2026-12-14' -> '14 Dec', or '14 Dec 2026' with the year. */
export function dayLabel(date, withYear = false) {
  if (!date) return ''
  const [y, m, d] = String(date).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return String(date)
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`
}

/** A UTC day `n` days after `date` (before, when n is negative). */
export function addDays(date, n) {
  const t = new Date(`${String(date).slice(0, 10)}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}

/** Today's UTC day. */
export const todayUtc = () => new Date().toISOString().slice(0, 10)

/** FIRST's EPSS probability as a percentage, as the feed words it. */
export function epssLabel(score) {
  if (score == null) return 'Not scored'
  const v = Number(score)
  if (v > 0.99) return 'over 99%'
  return v >= 0.095 ? `${Math.round(v * 100)}%` : `${(v * 100).toFixed(1)}%`
}

/** A usual week as the feed prints it: whole from 10 up, one decimal below. */
export const usualLabel = (n) => String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10)

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
/** 2 -> 'Two'; numbers past ten stay figures. */
export const countWord = (n) => WORDS[n] ?? String(n)

/** 'a', 'a and b', 'a, b and c' */
export function listJoin(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Per-group and per-day counts of claim rows ({ discovered_date, actor_id }) in [from, to]. */
export function windowCounts(rows, from, to) {
  const byGroup = {}
  const days = {}
  let total = 0
  for (const r of rows || []) {
    const d = r.discovered_date
    if (d < from || d > to) continue
    total += 1
    if (r.actor_id) {
      byGroup[r.actor_id] = (byGroup[r.actor_id] || 0) + 1
      ;(days[r.actor_id] ||= new Set()).add(d)
    }
  }
  return { total, byGroup, days, groups: Object.keys(byGroup).length }
}
