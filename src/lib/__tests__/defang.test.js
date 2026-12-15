import { describe, it, expect } from 'vitest'
import { defang, defangHost, defangOnion, isOnion } from '../defang'
import { publicActor } from '../publicActor'

describe('defang', () => {
  it('breaks web schemes and onion hosts in a claim name', () => {
    expect(defang('https://t.me/example_leaks')).toBe('hxxps://t.me/example_leaks')
    expect(defang('see http://abcxyz.onion/post')).toBe('see hxxp://abcxyz[.]onion/post')
    expect(defang('Acme Corp')).toBe('Acme Corp')
    expect(defang(null)).toBeNull()
  })

  it('does not touch a word that only starts with .onion', () => {
    expect(defang('a.onionring.example')).toBe('a.onionring.example')
  })

  it('breaks every dot of a bare host', () => {
    expect(defangHost('lockbitapt.onion')).toBe('lockbitapt[.]onion')
    expect(defangHost('leaks.example.com')).toBe('leaks[.]example[.]com')
    // Already defanged text is not broken twice
    expect(defangHost('leaks[.]example.com')).toBe('leaks[.]example[.]com')
  })

  it('leaves an indicator alone unless it is an onion address', () => {
    expect(isOnion('abc.onion')).toBe(true)
    expect(isOnion('8.8.8.8')).toBe(false)
    expect(defangOnion('http://abc.onion/x')).toBe('hxxp://abc[.]onion/x')
    expect(defangOnion('http://bad.example/x')).toBe('http://bad.example/x')
  })
})

describe('publicActor', () => {
  it('drops technique lists for every group', () => {
    const shown = publicActor({
      name: 'Qilin',
      source: 'misp_galaxy',
      ttps: ['T1486'],
      aliases: ['qilin'],
    })
    expect(shown.ttps).toEqual([])
    expect(shown.aliases).toEqual(['qilin'])
  })

  it('drops what Ransomware.live alone wrote about a group, and keeps the counts', () => {
    const shown = publicActor({
      name: 'x',
      source: 'ransomware.live',
      description: 'from the source',
      aliases: ['y'],
      target_sectors: ['health'],
      incidents_7d: 4,
    })
    expect(shown.description).toBeNull()
    expect(shown.aliases).toEqual([])
    expect(shown.target_sectors).toEqual([])
    expect(shown.incidents_7d).toBe(4)
    expect(publicActor(null)).toBeNull()
  })
})
