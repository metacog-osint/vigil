import { describe, it, expect } from 'vitest'
import { describeInterval } from '../buildInfo'

describe('describeInterval', () => {
  it.each([
    [60, 'every hour'],
    [360, 'every 6 hours'],
    [1440, 'daily'],
    [10080, 'weekly'],
    [30, 'every 30 minutes'],
    [2880, 'every 2 days'],
    [null, 'no set interval'],
  ])('%s -> %s', (minutes, text) => {
    expect(describeInterval(minutes)).toBe(text)
  })
})
