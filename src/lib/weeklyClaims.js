/**
 * Leak-site claims per week for the home page's chart: seven-day periods
 * counted back from the latest complete day, and the usual week beside them.
 * The usual week is the average of the eight weeks before the latest one, the
 * same period each group is compared with.
 */
import { addDays } from '../components/site/format'

export const CHART_WEEKS = 13
export const USUAL_WEEKS = 8

/** The first day the chart needs when its latest week ends on `day`. */
export const chartStart = (day, weeks = CHART_WEEKS) => addDays(day, 1 - 7 * weeks)

/**
 * @param {Array<{ discovered_date: string }>|null} rows every claim since chartStart(day)
 * @param {string} day the last day of the latest week (YYYY-MM-DD)
 * @returns {{ weeks: Array<{ from: string, to: string, count: number }>, usual: number }|null}
 *   weeks run oldest first; null when the claims could not be read
 */
export function weeklyClaims(rows, day, weeks = CHART_WEEKS) {
  if (!rows || !day) return null
  const list = Array.from({ length: weeks }, (_, i) => {
    const to = addDays(day, -7 * (weeks - 1 - i))
    return { from: addDays(to, -6), to, count: 0 }
  })
  for (const row of rows) {
    const d = String(row.discovered_date || '').slice(0, 10)
    const week = list.find((w) => d >= w.from && d <= w.to)
    if (week) week.count += 1
  }
  const before = list.slice(-1 - USUAL_WEEKS, -1)
  return { weeks: list, usual: before.reduce((sum, w) => sum + w.count, 0) / before.length }
}

/** Round axis values from 0 to at or above `max`, in three to six steps of 1, 2 or 5 times a power of ten. */
export function axisTicks(max) {
  const raw = Math.max(max, 4) / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].find((m) => m * power >= raw) * power)
  const ticks = [0]
  while (ticks[ticks.length - 1] < max || ticks.length < 3) ticks.push(ticks.length * step)
  return ticks
}
