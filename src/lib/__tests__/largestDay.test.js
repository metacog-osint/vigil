import { describe, it, expect } from 'vitest'
import { isBatch, largestDay, weekStart } from '../largestDay'

const claims = (days) =>
  Object.entries(days).flatMap(([discovered_date, n]) =>
    Array.from({ length: n }, () => ({ discovered_date }))
  )

describe('largestDay', () => {
  it('finds a batch that arrived on one day of the week', () => {
    const rows = claims({ '2026-12-22': 76, '2026-12-23': 10, '2026-12-24': 1, '2026-12-28': 25 })
    const largest = largestDay(rows, '2026-12-28')
    expect(largest).toEqual({ date: '2026-12-22', count: 76, total: 112 })
    expect(isBatch(largest)).toBe(true)
  })

  it('does not call an even week a batch, and names the latest of equal days', () => {
    const rows = claims({ '2026-12-23': 2, '2026-12-25': 2, '2026-12-28': 2 })
    const largest = largestDay(rows, '2026-12-28')
    expect(largest).toEqual({ date: '2026-12-28', count: 2, total: 6 })
    expect(isBatch(largest)).toBe(false)
  })

  it('does not call exactly half a batch', () => {
    expect(isBatch({ date: '2026-12-28', count: 3, total: 6 })).toBe(false)
  })

  it('gives nothing when there are no claims, no window or a failed read', () => {
    expect(largestDay([], '2026-12-28')).toBeNull()
    expect(largestDay(null, '2026-12-28')).toBeNull()
    expect(largestDay(claims({ '2026-12-28': 1 }), null)).toBeNull()
    expect(isBatch(null)).toBe(false)
  })

  it('counts only the seven days that end on the window end', () => {
    const rows = claims({ '2026-12-21': 50, '2026-12-22': 1, '2026-12-29': 50 })
    expect(weekStart('2026-12-28')).toBe('2026-12-22')
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(largestDay(rows, '2026-12-28')).toEqual({ date: '2026-12-22', count: 1, total: 1 })
  })
})
