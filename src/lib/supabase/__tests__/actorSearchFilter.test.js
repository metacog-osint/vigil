import { describe, it, expect } from 'vitest'
import { searchFilter } from '../threatActors'

describe('group search filter', () => {
  it('quotes the text, so a comma does not split the filter', () => {
    expect(searchFilter('lock, bit')).toBe('name.ilike."%lock, bit%",aliases.cs.{"lock, bit"}')
  })
  it('keeps brackets, quotes and wildcards as text', () => {
    expect(searchFilter('a(b)')).toBe('name.ilike."%a(b)%",aliases.cs.{"a(b)"}')
    expect(searchFilter('x"y')).toBe('name.ilike."%x\\"y%",aliases.cs.{"x\\"y"}')
    expect(searchFilter('50%_')).toBe('name.ilike."%50\\\\%\\\\_%",aliases.cs.{"50%_"}')
  })
})
