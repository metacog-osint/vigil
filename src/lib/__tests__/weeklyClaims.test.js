import { describe, it, expect } from 'vitest'
import { axisTicks, chartStart, weeklyClaims } from '../weeklyClaims'
import { usualLabel } from '../../components/site/format'

const claims = (date, n) => Array.from({ length: n }, () => ({ discovered_date: date }))

describe('weekly claims', () => {
  it('counts seven-day periods back from the latest day, across a new year', () => {
    const { weeks } = weeklyClaims(
      [...claims('2027-01-02', 3), ...claims('2026-12-27', 2), ...claims('2026-12-26', 5)],
      '2027-01-02'
    )
    expect(weeks).toHaveLength(13)
    expect(weeks[12]).toEqual({ from: '2026-12-27', to: '2027-01-02', count: 5 })
    expect(weeks[11]).toEqual({ from: '2026-12-20', to: '2026-12-26', count: 5 })
    expect(weeks[0].from).toBe(chartStart('2027-01-02'))
  })

  it('leaves out claims after the latest day and before the first', () => {
    const { weeks } = weeklyClaims(
      [...claims('2026-12-30', 4), ...claims('2026-09-01', 4)],
      '2026-12-29'
    )
    expect(weeks.every((w) => w.count === 0)).toBe(true)
  })

  it('takes the usual week from the 8 weeks before the latest one only', () => {
    const { usual } = weeklyClaims(
      [
        ...claims('2026-12-29', 100), // the latest week
        ...claims('2026-12-22', 16), // the week before
        ...claims('2026-10-28', 8), // the 8th week before
        ...claims('2026-10-27', 90), // the 9th
      ],
      '2026-12-29'
    )
    expect(usual).toBe(3)
  })

  it('is null when the claims could not be read', () => {
    expect(weeklyClaims(null, '2026-12-29')).toBeNull()
  })

  it('gives round axis values that cover the largest week', () => {
    expect(axisTicks(734)).toEqual([0, 200, 400, 600, 800])
    expect(axisTicks(0)).toEqual([0, 1, 2])
    for (const max of [1, 3, 9, 41, 100, 999, 1001, 12000]) {
      const ticks = axisTicks(max)
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max)
      expect(ticks.length).toBeLessThanOrEqual(7)
      expect(ticks.every(Number.isInteger)).toBe(true)
    }
  })

  it('prints a usual week whole from 10 up', () => {
    expect([32.4, 10, 9.96, 3.25].map(usualLabel)).toEqual(['32', '10', '10', '3.3'])
  })
})
