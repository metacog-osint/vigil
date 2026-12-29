/**
 * How much of a group's week arrived on one day.
 *
 * The rule that marks a group unusual asks for claims on at least 3 days, so a
 * large batch posted on one day still passes when a few more follow. The share
 * of the largest day lets a reader tell a batch from a steady week. Used by the
 * home page, the group page and /api/feed.
 */

const DAY_MS = 86400000

/** The first of the seven UTC days that end on `end` (YYYY-MM-DD). */
export function weekStart(end) {
  return new Date(Date.parse(`${String(end).slice(0, 10)}T00:00:00Z`) - 6 * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

/**
 * The day with the most claims in the seven days ending on `end`.
 * @param {Array<{ discovered_date: string }>|null} rows one group's claims
 * @returns {{ date: string, count: number, total: number }|null} null when there is nothing to count.
 *   On a tie, the latest day.
 */
export function largestDay(rows, end) {
  if (!rows || !end) return null
  const to = String(end).slice(0, 10)
  const from = weekStart(to)
  const perDay = {}
  let total = 0
  for (const row of rows) {
    const d = String(row.discovered_date || '').slice(0, 10)
    if (d < from || d > to) continue
    perDay[d] = (perDay[d] || 0) + 1
    total += 1
  }
  if (!total) return null
  const [date, count] = Object.entries(perDay).sort(
    ([d1, n1], [d2, n2]) => n2 - n1 || d2.localeCompare(d1)
  )[0]
  return { date, count, total }
}

/** Whether more than half of the week's claims share one day (VG-IND-3). */
export const isBatch = (largest) => Boolean(largest) && largest.count * 2 > largest.total
