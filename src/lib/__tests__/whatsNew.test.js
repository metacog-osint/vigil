import { describe, it, expect, vi } from 'vitest'

const calls = []
vi.mock('../supabase/client', () => ({
  supabase: {
    from: (table) => {
      const call = { table, filters: [] }
      calls.push(call)
      const chain = {
        select: () => chain,
        not: () => chain,
        gte: (column) => (call.filters.push(['gte', column]), chain),
        in: (column, values) => (call.filters.push(['in', column, values]), chain),
        then: (resolve) => resolve({ count: 1 }),
      }
      return chain
    },
  },
}))

import { getNewItemCounts, INDICATOR_TYPES } from '../whatsNew'

describe('getNewItemCounts', () => {
  it('names the indicator types, so the count can use the index on (type, created_at)', async () => {
    const { breakdown } = await getNewItemCounts(new Date('2026-12-30T00:00:00Z'))

    expect(breakdown.iocs).toBe(1)
    const iocs = calls.find((c) => c.table === 'iocs')
    expect(iocs.filters).toContainEqual(['in', 'type', INDICATOR_TYPES])
    expect(iocs.filters).toContainEqual(['gte', 'created_at'])
  })
})
