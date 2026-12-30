import { describe, it, expect } from 'vitest'
import { dropExcluded, withoutExcluded } from '../supabase/excluded'

const rows = [
  { id: 'a', excluded_reason: null },
  { id: 'b', excluded_reason: 'test row' },
  { id: 'c' },
]

describe('excluded iocs rows', () => {
  it('drops rows that carry a reason', () => {
    expect(dropExcluded(rows).map((r) => r.id)).toEqual(['a', 'c'])
    expect(dropExcluded(null)).toEqual([])
  })

  it('keeps the count and error of a result', () => {
    expect(withoutExcluded({ data: rows, count: 3, error: null })).toMatchObject({
      count: 3,
      error: null,
      data: [rows[0], rows[2]],
    })
    expect(withoutExcluded({ data: null, error: 'x' })).toEqual({ data: null, error: 'x' })
  })
})
