import { describe, expect, it } from 'vitest'
import { eventReliabilityKind, feedName, reliabilityFor } from '../reliability'

describe('reliabilityFor: a label only where the row carries a basis', () => {
  it('calls every leak-site incident an unverified claim, whatever its status', () => {
    for (const status of ['claimed', 'confirmed', undefined]) {
      const info = reliabilityFor('incident', { status })
      expect(info.label).toBe('Unverified claim (posted by the group)')
      expect(info.hint).toMatch(/^Claimed: /)
    }
  })

  it('marks a vulnerability confirmed exploited only when it has a KEV date', () => {
    expect(reliabilityFor('vulnerability', { kev_date: '2026-11-01' }).label).toBe(
      'Confirmed exploited (CISA)'
    )
    expect(reliabilityFor('vulnerability', { kev_date: null })).toBeNull()
  })

  it('calls an alert an official advisory and names its publisher', () => {
    const info = reliabilityFor('alert', { source: 'cisa' })
    expect(info.label).toBe('Official advisory')
    expect(info.hint).toBe('Published by CISA')
    expect(reliabilityFor('alert', {}).hint).toBe('Published by the issuing agency')
  })

  it('labels GitHub advisories only', () => {
    expect(reliabilityFor('advisory', { source: 'github_ghsa' }).label).toBe('Official advisory')
    expect(reliabilityFor('advisory', { source: 'somewhere-else' })).toBeNull()
  })

  it('names the feed that reported an indicator, and labels none without a source', () => {
    expect(reliabilityFor('ioc', { source: 'threatfox' }).label).toBe('Reported by ThreatFox')
    expect(reliabilityFor('ioc', { source: 'newfeed' }).label).toBe('Reported by newfeed')
    expect(reliabilityFor('ioc', {})).toBeNull()
  })

  it("follows Have I Been Pwned's own verified flag", () => {
    expect(reliabilityFor('breach', { source: 'hibp', is_verified: true }).label).toBe(
      'Verified breach (Have I Been Pwned)'
    )
    expect(reliabilityFor('breach', { source: 'hibp', is_verified: false }).label).toBe(
      'Unverified breach (Have I Been Pwned)'
    )
    expect(reliabilityFor('breach', { source: 'hibp' })).toBeNull()
  })

  it('gives no label for an unknown kind or a missing row', () => {
    expect(reliabilityFor('sanction', { source: 'ofac-sdn' })).toBeNull()
    expect(reliabilityFor('incident', null)).toBeNull()
    expect(eventReliabilityKind('something')).toBeNull()
  })

  it('maps feed ids to their names', () => {
    expect(feedName('malwarebazaar')).toBe('MalwareBazaar')
    expect(feedName(null)).toBeNull()
  })
})
