// The surge rule of migration 179 (apply_actor_surges) and the trend rule of
// migration 077 it replaced, in JavaScript, so a backtest needs no database.
//
// A group's claims are an object from a day number (days since 1970-01-01) to a
// count. `day` is the day a rule runs on, as p_day is in the migration.

const DAY_MS = 86400000

export const toDay = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS
export const toIso = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10)

/** P(X >= k): negative binomial when the variance is above the mean, else Poisson (count_upper_tail). */
export function upperTail(k, mean, variance) {
  if (k <= 0) return 1
  if (mean <= 0) return 0
  let sum = 0
  if (variance <= mean * 1.0001) {
    let term = Math.exp(-mean)
    for (let i = 0; i < k; i++) {
      sum += term
      term *= mean / (i + 1)
    }
  } else {
    const p = mean / variance
    const r = (mean * p) / (1 - p)
    let term = p ** r
    for (let i = 0; i < k; i++) {
      sum += term
      term *= ((i + r) / (i + 1)) * (1 - p)
    }
  }
  return Math.max(0, 1 - sum)
}

/**
 * Whether a group's 7 days before `day` meet the surge rule, and the figures behind it. Null when they do not.
 * `minDays` and `poisson` give the two alternatives the migration's header lists.
 */
export function surge(claims, day, { minDays = 3, poisson = false } = {}) {
  const weeks = new Array(9).fill(0) // week 0 is the window, weeks 1 to 8 the baseline
  const window = []
  for (let i = 1; i <= 63; i++) {
    const n = claims[day - i] || 0
    weeks[Math.floor((i - 1) / 7)] += n
    if (i <= 7) window.push(n)
  }
  const count = weeks[0]
  const daysPosting = window.filter(Boolean).length
  if (count < 5 || daysPosting < minDays) return null
  const base = weeks.slice(1)
  const total = base.reduce((a, n) => a + n, 0)
  const mean = total / 8
  const squares = base.reduce((a, n) => a + n * n, 0)
  const variance = Math.max((squares - (total * total) / 8) / 7, 0)
  const used = Math.max(mean, 1)
  const p = upperTail(count, used, poisson ? used : Math.max(variance, used))
  if (!(p < 0.01)) return null
  const largest = Math.max(...window)
  return {
    count,
    daysPosting,
    mean,
    p,
    largest,
    batch: largest * 2 > count, // VG-IND-3: more than half of the week on one day
    noBaseline: total === 0,
  }
}

/** Migration 077's rule: at least 3 claims in 8 calendar days, and over 1.25 times the 7 days before. */
export function oldTrend(claims, day) {
  let now = 0
  let before = 0
  for (let i = 0; i < 8; i++) now += claims[day - i] || 0
  for (let i = 8; i < 15; i++) before += claims[day - i] || 0
  return now >= 3 && now > Math.max(before, 1) * 1.25 ? { count: now } : null
}
