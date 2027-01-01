/**
 * The surge rule's evaluation: results.json is what the script builds from claims.json, the script's rule gives
 * the values the database gave, and the page shows the figures in that file.
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { evaluate, readClaims, readResults } from '../eval-surge-rule.mjs'
import { oldTrend, surge, toDay, upperTail } from '../lib/surgeRule.mjs'
import { SECTION_DESCRIPTIONS } from '../lib/sectionPages.mjs'
import SurgeEvaluation from '../../src/pages/open/SurgeEvaluation'

const results = readResults()
const [backtest, first, second] = results.periods

describe('the surge rule in JavaScript', () => {
  it('gives the chance the database stored for two groups', () => {
    // threat_actors.surge_p: pixelleaks on 19 Nov 2026 (1.1e-5 in migration 179) and payload on 1 Jan 2027
    const on = (name, day) => surge(claimsOf(name), toDay(day))
    expect(on('pixelleaks', '2026-11-19')).toMatchObject({ count: 25, daysPosting: 5 })
    expect(on('pixelleaks', '2026-11-19').p).toBeCloseTo(1.1e-5, 6)
    expect(on('payload', '2027-01-01').p).toBeCloseTo(0.00138919639145585, 12)
  })

  it('asks for 5 claims on 3 days', () => {
    const day = toDay('2026-12-10')
    expect(surge({ [day - 1]: 2, [day - 2]: 1, [day - 3]: 1 }, day)).toBeNull()
    expect(surge({ [day - 1]: 20, [day - 2]: 5 }, day)).toBeNull()
    expect(surge({ [day - 1]: 20, [day - 2]: 1, [day - 3]: 1 }, day)).toMatchObject({
      count: 22,
      batch: true,
      noBaseline: true,
    })
    // The day itself is not complete, so its claims do not count
    expect(surge({ [day]: 20, [day - 1]: 2, [day - 2]: 2 }, day)).toBeNull()
  })

  it('keeps the old rule as it was, with the day itself counted', () => {
    const day = toDay('2026-12-10')
    expect(oldTrend({ [day]: 3 }, day)).not.toBeNull()
    expect(oldTrend({ [day]: 2 }, day)).toBeNull()
    expect(oldTrend({ [day]: 5, [day - 8]: 4 }, day)).toBeNull()
  })

  it('has a tail that is 1 at zero and falls as the count rises', () => {
    expect(upperTail(0, 2, 4)).toBe(1)
    expect(upperTail(5, 2, 4)).toBeGreaterThan(upperTail(6, 2, 4))
    expect(upperTail(1, 1, 1)).toBeCloseTo(1 - Math.exp(-1), 12)
  })
})

function claimsOf(name) {
  const group = readClaims().groups.find((g) => g.name === name)
  return Object.fromEntries(Object.entries(group.days).map(([iso, n]) => [toDay(iso), n]))
}

describe('results.json', () => {
  it('is what the script builds from claims.json', () => {
    expect(evaluate(readClaims())).toEqual(results)
  })

  it('agrees with the backtest table in migration 179', () => {
    const sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/179_actor_surge_rule.sql'),
      'utf8'
    )
    const row = (start) => {
      const line = sql.split(/\r?\n/).find((l) => l.startsWith(`--   ${start}`))
      return line
        .match(/([\d.]+) \/ +(\d+) +(\d+) +(\d+) +(\d+)/)
        .slice(1)
        .map(Number)
    }
    const shown = (r) => [Number(r.perDay.toFixed(1)), r.most, r.daysWithNone, r.episodes, r.groups]
    expect(row('NegBin  p<.01, >=5 claims, >=3 days')).toEqual(shown(results.alternatives.surge))
    expect(row('NegBin  p<.01, >=5 claims, >=2 days')).toEqual(shown(results.alternatives.twoDays))
    expect(row('Poisson p<.01')).toEqual(shown(results.alternatives.poisson))
    expect(row('current 077')).toEqual(shown(results.headerOld))
  })

  it('flags the groups the live site had flagged', () => {
    expect(results.live.rebuilt).toEqual(results.live.listed)
  })

  it('carries the sentences the page writes out', () => {
    expect(second.surge.perDay).toBeGreaterThan(3 * backtest.surge.perDay)
    expect(second.surge.daysWithNone).toBe(0)
    expect(results.whole.batch * 2).toBeGreaterThan(results.whole.flags)
    expect(results.example.quiet).toBe(0)
    expect(results.live.listed).toHaveLength(2)
    for (const id of ['backtest', 'first'])
      expect(results.withLate[id].perDay).toBe(
        results.periods.find((p) => p.id === id).surge.perDay
      )
  })

  it('holds no victim names', () => {
    const input = readClaims()
    for (const g of input.groups) {
      expect(Object.keys(g).filter((k) => !['name', 'days', 'late'].includes(k))).toEqual([])
      for (const part of [g.days, g.late || {}])
        for (const [iso, n] of Object.entries(part)) {
          expect(iso).toMatch(/^2026-\d\d-\d\d$/)
          expect(Number.isInteger(n)).toBe(true)
        }
    }
  })
})

describe('the evaluation page', () => {
  const show = () =>
    render(createElement(MemoryRouter, null, createElement(SurgeEvaluation))).container

  it('shows the rates of each period in its table and its first paragraph', () => {
    const page = show()
    const cells = [...page.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((c) => c.textContent)
    )
    const row = (label) => cells.find((c) => c[0] === label).slice(1)
    expect(row('Surge rule: flags a day')).toEqual(
      [backtest, first, second].map((p) => p.surge.perDay.toFixed(2))
    )
    expect(row('Surge rule: flags in all')).toEqual(
      [backtest, first, second].map((p) => String(p.surge.flags))
    )
    const lede = page.querySelector('h1 + p').textContent
    for (const p of [backtest, first, second]) expect(lede).toContain(p.surge.perDay.toFixed(2))
    expect(lede).toContain('accuracy of the rule is not known')
  })

  it('draws one column for each day with a flag', () => {
    expect(show().querySelectorAll('.flags rect')).toHaveLength(
      results.daily.filter(([, , n]) => n > 0).length
    )
  })

  it('has the same rates in the address card and the README', () => {
    const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8')
    for (const text of [SECTION_DESCRIPTIONS['/surge-evaluation'], readme])
      for (const p of [backtest, second])
        expect(text).toContain(`${p.surge.perDay} a day`.replace('1.01 a day', '1.01 flags a day'))
  })
})
