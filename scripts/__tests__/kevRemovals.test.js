/**
 * From 25 November 2026 the step that clears CVEs CISA removes timed out on
 * every run, each run was logged as a success, and the feed health check
 * passed. These are the cases that would have said so.
 */
import { describe, expect, it } from 'vitest'
import { kevRemovals, kevSummary, KNOWN_FAULT } from '../kev-removals.mjs'

const TIMEOUT = '{"code":"57014","message":"canceling statement due to statement timeout"}'
const AFTER = new Date('2027-02-01T00:00:00Z')
const BEFORE = new Date('2026-12-29T00:00:00Z')

const catalogue = {
  catalogVersion: '2027.01.31',
  dateReleased: '2027-01-31T18:00:00Z',
  vulnerabilities: [{ cveID: 'CVE-2026-1' }, { cveID: 'CVE-2026-2' }],
}
const run = (reconcile, started_at = '2027-01-31T22:45:00Z') => ({
  started_at,
  status: 'success',
  metadata: { result: { reconcile } },
})
const clean = { cleared: 0, cve_ids: [], catalog_version: '2027.01.31' }
const both = ['CVE-2026-1', 'CVE-2026-2']

describe('kevRemovals', () => {
  it('passes when the step ran and the lists agree', () => {
    const out = kevRemovals({ run: run(clean), listed: both, catalogue, now: AFTER })
    expect(out.problems).toEqual([])
    expect(out.known).toEqual([])
  })

  it('fails on a reconcile error in a run logged as success', () => {
    const out = kevRemovals({ run: run({ error: TIMEOUT }), listed: both, catalogue, now: AFTER })
    expect(out.problems).toHaveLength(1)
    expect(out.problems[0]).toMatch(/57014/)
  })

  it('fails when Vigil lists a CVE CISA does not, whatever the run says', () => {
    const listed = [...both, 'CVE-2026-9']
    const out = kevRemovals({ run: run(clean), listed, catalogue, now: AFTER })
    expect(out.problems).toEqual([expect.stringContaining('CVE-2026-9')])
  })

  it('waits when CISA published after the last read', () => {
    const listed = [...both, 'CVE-2026-9']
    const early = { ...clean, catalog_version: '2027.01.29' }
    const out = kevRemovals({ run: run(early), listed, catalogue, now: AFTER })
    expect(out.problems).toEqual([])
    expect(out.notes[0]).toMatch(/CVE-2026-9.*not read that version yet/)
  })

  it('fails when the step never ran, held rows back, or no run is found', () => {
    for (const r of [run(null), run({ cleared: 0, held: 26 }), undefined]) {
      const out = kevRemovals({ run: r, listed: both, catalogue, now: AFTER })
      expect(out.problems).toHaveLength(1)
    }
  })

  it('still judges the run when CISA cannot be read', () => {
    const args = { listed: ['CVE-2026-9'], catalogue: null, now: AFTER }
    expect(kevRemovals({ ...args, run: run(clean) }).problems).toEqual([])
    expect(kevRemovals({ ...args, run: run({ error: TIMEOUT }) }).problems).toHaveLength(1)
  })
})

describe('the known fault', () => {
  const listed = [...both, ...KNOWN_FAULT.cves]
  const failing = run({ error: TIMEOUT })

  it('is reported without failing until its date, then fails', () => {
    const before = kevRemovals({ run: failing, listed, catalogue, now: BEFORE })
    expect(before.problems).toEqual([])
    expect(before.known).toHaveLength(2)
    expect(kevSummary(before)).toMatch(/CVE-2026-80325, CVE-2026-80326/)
    expect(kevRemovals({ run: failing, listed, catalogue, now: AFTER }).problems).toHaveLength(2)
  })

  it('excuses no other error and no other CVE', () => {
    const out = kevRemovals({
      run: run({ error: 'permission denied' }),
      listed: [...listed, 'CVE-2026-9'],
      catalogue,
      now: BEFORE,
    })
    expect(out.problems).toHaveLength(2)
    expect(out.problems[1]).toContain('CVE-2026-9')
    expect(out.problems[1]).not.toContain('CVE-2026-80325')
  })
})
