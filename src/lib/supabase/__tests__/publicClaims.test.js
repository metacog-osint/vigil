/**
 * The open Claims page, the landing page and the open Trends page read claims
 * through this module. The rule it protects: only RansomLook's claims, through
 * the commercial view, with names from the commercial actor view, and every
 * address in a name defanged.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls = []
let respond

vi.mock('../client', () => {
  const makeQuery = (table) => {
    const call = { table, ops: [] }
    calls.push(call)
    const query = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === 'then') {
            return (resolve, reject) => Promise.resolve(respond(call)).then(resolve, reject)
          }
          return (...args) => {
            call.ops.push([prop, ...args])
            return query
          }
        },
      }
    )
    return query
  }
  return { supabase: { from: vi.fn((table) => makeQuery(table)) } }
})

import { publicClaims, likePattern } from '../publicClaims'

const op = (call, name) => call.ops.find((o) => o[0] === name)

describe('publicClaims', () => {
  beforeEach(() => {
    calls.length = 0
    respond = (call) =>
      call.table === 'threat_actors_commercial'
        ? { data: [{ actor_id: 'a1', name: 'Qilin' }], error: null }
        : {
            data: [
              {
                incident_id: 'i1',
                actor_id: 'a1',
                victim_name: 'https://t.me/leaks',
                discovered_date: '2026-12-13',
                victim_country: null,
                victim_sector: null,
              },
              {
                incident_id: 'i2',
                actor_id: 'a9',
                victim_name: 'Acme',
                discovered_date: '2026-12-13',
                victim_country: 'US',
                victim_sector: 'Manufacturing',
              },
            ],
            count: 2,
            error: null,
          }
  })

  it('reads only RansomLook claims, from the commercial view', async () => {
    const { data, count } = await publicClaims.list({ search: 'a', days: 7 })

    const claims = calls[0]
    expect(claims.table).toBe('incidents_commercial')
    expect(op(claims, 'contains')).toEqual(['contains', 'sources', ['ransomlook']])
    expect(op(claims, 'ilike')).toEqual(['ilike', 'victim_name', '%a%'])
    expect(op(claims, 'gte')[1]).toBe('discovered_date')
    expect(calls.some((c) => c.table === 'incidents')).toBe(false)

    expect(calls[1].table).toBe('threat_actors_commercial')
    expect(count).toBe(2)
    expect(data[0]).toMatchObject({ victim: 'hxxps://t.me/leaks', actor: 'Qilin', actorId: 'a1' })
    // A group the commercial view does not list stays unnamed
    expect(data[1].actor).toBeNull()
  })

  it('reads every claim held when no period is given', async () => {
    await publicClaims.list({ days: null })
    expect(op(calls[0], 'gte')).toBeUndefined()
  })

  it("treats a visitor's wildcards as text", () => {
    expect(likePattern('50%_off\\')).toBe('%50\\%\\_off\\\\%')
  })

  it('pages past 1,000 rows and fills quiet days with 0', async () => {
    const day = (n) => {
      const d = new Date()
      d.setUTCHours(0, 0, 0, 0)
      d.setUTCDate(d.getUTCDate() - n)
      return d.toISOString().slice(0, 10)
    }
    respond = (call) => {
      const from = op(call, 'range')[1]
      if (from === 0)
        return { data: Array(1000).fill({ discovered_date: day(1) }), count: 1500, error: null }
      return { data: Array(500).fill({ discovered_date: day(3) }), error: null }
    }

    const rows = await publicClaims.dailyCounts(5)

    expect(calls).toHaveLength(2)
    expect(op(calls[1], 'range')).toEqual(['range', 1000, 1999])
    expect(rows.map((r) => r.count)).toEqual([0, 0, 500, 0, 1000])
    expect(rows.at(-1).date).toBe(day(1))
  })

  it('returns null, not a short count, when a page fails', async () => {
    respond = (call) =>
      op(call, 'range')[1] === 0
        ? { data: Array(1000).fill({ discovered_date: '2026-12-01' }), count: 1200, error: null }
        : { data: null, error: { message: 'timeout' } }
    expect(await publicClaims.dailyCounts(30)).toBeNull()
  })

  it('compares two complete weeks of equal length', async () => {
    respond = (call) => ({ count: op(call, 'lt')[2] === op(call, 'gte')[2] ? 0 : 480, error: null })
    const week = await publicClaims.weekOverWeek()
    const [current, previous] = calls
    expect(op(current, 'contains')).toEqual(['contains', 'sources', ['ransomlook']])
    expect(op(previous, 'lt')[2]).toBe(op(current, 'gte')[2])
    expect(week.currentWeek.incidents_total).toBe(480)
    expect(week.incidentChange).toBe(0)
  })
})
