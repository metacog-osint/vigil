// Rebuilds the evaluation of the surge rule (migration 179) shown on /surge-evaluation.
//
//   node scripts/eval-surge-rule.mjs           prints the tables and compares them with results.json
//   node scripts/eval-surge-rule.mjs --write   writes results.json
//   node scripts/eval-surge-rule.mjs --fetch   reads the claims again into claims.json (needs
//                                              VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY)
//
// claims.json holds RansomLook's claims per group per day (CC BY 4.0), with no victim names. A claim stored 7 or
// more days after its own date is under `late`: the rule could not have counted it on the days it covers, so the
// tables leave it out and `withLate` gives the figures with it.

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { oldTrend, surge, toDay, toIso } from './lib/surgeRule.mjs'

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../research/surge-rule-evaluation')
const CLAIMS = resolve(DIR, 'claims.json')
const RESULTS = resolve(DIR, 'results.json')

export const FIRST_CLAIM = '2026-06-24' // 63 days before the first day tested
export const LAST_DAY = '2026-12-31'
export const PERIODS = [
  { id: 'backtest', from: '2026-08-26', to: '2026-11-19' },
  { id: 'first', from: '2026-11-20', to: '2026-12-09' },
  { id: 'second', from: '2026-12-10', to: LAST_DAY },
]
const RULES = {
  old: oldTrend,
  surge,
  poisson: (claims, day) => surge(claims, day, { poisson: true }),
  twoDays: (claims, day) => surge(claims, day, { minDays: 2 }),
}
const EXAMPLE = 'The Gentlemen'

const round = (n, places = 2) => Number(n.toFixed(places))

function byDay(groups, withLate) {
  return groups.map((g) => {
    const claims = {}
    for (const part of withLate ? [g.days, g.late] : [g.days])
      for (const [iso, n] of Object.entries(part || {})) {
        const day = toDay(iso)
        claims[day] = (claims[day] || 0) + n
      }
    return { name: g.name, claims }
  })
}

/** Counts of one rule over the days from `from` to `to`. An episode is a run of days in a row for one group. */
function count(groups, rule, from, to) {
  const perDay = []
  const seen = new Set()
  let before = new Set()
  let episodes = 0
  let batch = 0
  let noBaseline = 0
  for (let day = toDay(from); day <= toDay(to); day++) {
    const today = new Set()
    groups.forEach((g, i) => {
      const flag = rule(g.claims, day)
      if (!flag) return
      today.add(i)
      seen.add(i)
      if (!before.has(i)) episodes++
      if (flag.batch) batch++
      if (flag.noBaseline) noBaseline++
    })
    perDay.push(today.size)
    before = today
  }
  const flags = perDay.reduce((a, n) => a + n, 0)
  return {
    flags,
    perDay: round(flags / perDay.length),
    most: Math.max(...perDay),
    daysWithNone: perDay.filter((n) => n === 0).length,
    episodes,
    groups: seen.size,
    ...(rule === oldTrend ? {} : { batch, noBaseline }),
  }
}

function claimsBetween(groups, from, to) {
  let n = 0
  for (const g of groups)
    for (const [day, c] of Object.entries(g.claims))
      if (Number(day) >= toDay(from) && Number(day) <= toDay(to)) n += c
  return n
}

export function evaluate(input) {
  const groups = byDay(input.groups, false)
  const withLate = byDay(input.groups, true)
  const whole = [PERIODS[0].from, LAST_DAY]
  const after = [PERIODS[1].from, LAST_DAY]
  const daily = []
  for (let day = toDay(whole[0]); day <= toDay(whole[1]); day++)
    daily.push([
      toIso(day),
      groups.filter((g) => oldTrend(g.claims, day)).length,
      groups.filter((g) => surge(g.claims, day)).length,
    ])

  // The migration's header counted the old rule before 19 November had ended, so that day had no claims yet
  const lastBacktest = PERIODS[0].to
  const headerOld = count(
    groups.map((g) => ({ ...g, claims: { ...g.claims, [toDay(lastBacktest)]: 0 } })),
    oldTrend,
    PERIODS[0].from,
    lastBacktest
  )

  const example = groups.find((g) => g.name === EXAMPLE)
  const exampleDays = []
  for (let day = toDay(whole[0]); day <= toDay(whole[1]); day++) {
    const flag = surge(example.claims, day)
    if (flag)
      exampleDays.push({
        day: toIso(day),
        claims: flag.count,
        largest: flag.largest,
        usualWeek: round(flag.mean, 1),
        p: round(flag.p, 4),
      })
  }

  // The day after the last one tested, which the live site had flagged by its own run of the rule
  const liveDay = toDay(input.live.day)
  const rebuilt = withLate
    .map((g) => ({ name: g.name, flag: surge(g.claims, liveDay) }))
    .filter((g) => g.flag)
    .map((g) => ({ name: g.name, claims: g.flag.count }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    claimsFrom: FIRST_CLAIM,
    lastDay: LAST_DAY,
    readOn: input.readOn,
    claims: claimsBetween(groups, FIRST_CLAIM, LAST_DAY),
    lateClaims:
      claimsBetween(withLate, FIRST_CLAIM, LAST_DAY) - claimsBetween(groups, FIRST_CLAIM, LAST_DAY),
    groups: groups.filter((g) => Object.keys(g.claims).length).length,
    periods: PERIODS.map((p) => {
      const days = toDay(p.to) - toDay(p.from) + 1
      return {
        ...p,
        days,
        claimsPerDay: round(claimsBetween(groups, p.from, p.to) / days, 1),
        old: count(groups, oldTrend, p.from, p.to),
        surge: count(groups, surge, p.from, p.to),
      }
    }),
    after: count(groups, surge, ...after),
    whole: count(groups, surge, ...whole),
    alternatives: Object.fromEntries(
      Object.entries(RULES).map(([id, rule]) => [
        id,
        count(groups, rule, PERIODS[0].from, PERIODS[0].to),
      ])
    ),
    headerOld,
    withLate: Object.fromEntries(PERIODS.map((p) => [p.id, count(withLate, surge, p.from, p.to)])),
    example: {
      name: EXAMPLE,
      quiet: claimsBetween([example], '2026-12-13', '2026-12-21'),
      twoWeeks: claimsBetween([example], '2026-12-14', '2026-12-27'),
      days: exampleDays,
    },
    live: { day: input.live.day, listed: input.live.flags, rebuilt },
    daily,
  }
}

export const readClaims = () => JSON.parse(readFileSync(CLAIMS, 'utf8'))
export const readResults = () => JSON.parse(readFileSync(RESULTS, 'utf8'))

async function fetchClaims() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY')
  const all = async (query) => {
    const rows = []
    for (;;) {
      const res = await fetch(`${url}/rest/v1/${query}`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Range: `${rows.length}-${rows.length + 999}`,
        },
      })
      if (!res.ok) throw new Error(`${query.split('?')[0]}: HTTP ${res.status}`)
      const page = await res.json()
      rows.push(...page)
      if (page.length < 1000) return rows
    }
  }
  const range = `discovered_date=gte.${FIRST_CLAIM}&discovered_date=lte.${LAST_DAY}`
  const claims = await all(
    `incidents_commercial?select=incident_id,actor_id,discovered_date&sources=cs.{ransomlook}&${range}&order=incident_id`
  )
  // The time a claim was stored is on the table, which withholds a few rows from a reader without an account
  const stored = new Map(
    (await all(`incidents?select=id,created_at&${range}&order=id`)).map((r) => [r.id, r.created_at])
  )
  const names = new Map(
    (await all('threat_actors_commercial?select=actor_id,name&order=actor_id')).map((r) => [
      r.actor_id,
      r.name,
    ])
  )
  const live = await all(
    'threat_actors?select=id,surge_claims_7d,surge_window_end&surge=is.true&order=id'
  )
  const groups = new Map()
  let unknown = 0
  for (const c of claims) {
    if (!c.actor_id) continue
    if (!groups.has(c.actor_id))
      groups.set(c.actor_id, { name: names.get(c.actor_id) || c.actor_id, days: {}, late: {} })
    const at = stored.get(c.incident_id)
    if (!at) unknown++
    const late = at && Date.parse(at) / 86400000 - toDay(c.discovered_date) >= 7
    const part = groups.get(c.actor_id)[late ? 'late' : 'days']
    part[c.discovered_date] = (part[c.discovered_date] || 0) + 1
  }
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort())
  const out = {
    source:
      'RansomLook, https://www.ransomlook.io/ (CC BY 4.0), counted per group per day by Vigil',
    readOn: new Date().toISOString().slice(0, 10),
    storedTimeWithheld: unknown,
    live: {
      day: toIso(toDay(live[0].surge_window_end) + 1),
      flags: live
        .map((r) => ({ name: names.get(r.id) || r.id, claims: r.surge_claims_7d }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    },
    groups: [...groups.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({
        name: g.name,
        days: sorted(g.days),
        ...(Object.keys(g.late).length ? { late: sorted(g.late) } : {}),
      })),
  }
  const lines = out.groups.map((g) => `    ${JSON.stringify(g)}`).join(',\n')
  const head = JSON.stringify({ ...out, groups: undefined }, null, 2).replace(/\n}$/, '')
  writeFileSync(CLAIMS, `${head},\n  "groups": [\n${lines}\n  ]\n}\n`)
  console.log(
    `${claims.length} claims from ${groups.size} groups; stored time withheld for ${unknown}`
  )
}

/** results.json with one line per day of `daily`, so a change reads as one line. */
const format = (r) => {
  const daily = r.daily.map((d) => `    ${JSON.stringify(d)}`).join(',\n')
  const head = JSON.stringify({ ...r, daily: undefined }, null, 2).replace(/\n}$/, '')
  return `${head},\n  "daily": [\n${daily}\n  ]\n}\n`
}

function print(r) {
  console.log(`\n${r.claims} claims from ${r.groups} groups, ${r.claimsFrom} to ${r.lastDay}`)
  console.log(`${r.lateClaims} more were stored a week or more late and are left out\n`)
  console.table(
    r.periods.map((p) => ({
      period: `${p.from} to ${p.to}`,
      days: p.days,
      'claims/day': p.claimsPerDay,
      'old rule/day': p.old.perDay,
      'surge/day': p.surge.perDay,
      most: p.surge.most,
      'days with none': p.surge.daysWithNone,
      flags: p.surge.flags,
      'over half on one day': p.surge.batch,
      'no baseline': p.surge.noBaseline,
    }))
  )
  console.log('The rules compared over the backtest')
  console.table(r.alternatives)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.includes('--fetch')) await fetchClaims()
  const results = evaluate(readClaims())
  print(results)
  if (args.includes('--write')) {
    writeFileSync(RESULTS, format(results))
    console.log('Wrote results.json')
  } else if (!args.includes('--fetch')) {
    const same = JSON.stringify(results) === JSON.stringify(readResults())
    console.log(same ? 'Matches results.json' : 'DIFFERS from results.json')
    if (!same) process.exitCode = 1
  }
}
