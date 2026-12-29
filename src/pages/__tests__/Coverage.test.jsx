import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { JOBS_BY_ID, SCHEDULED_JOBS } from '../../../workers/src/feeds/registry.js'
import Coverage, { COVERAGE, NO_OUTSIDE_SOURCE } from '../Coverage'
import { describeInterval } from '../../lib/buildInfo'
import { feedHealth } from '../../lib/supabase'

vi.mock('../../lib/supabase', () => ({ feedHealth: { getSourceDates: vi.fn() } }))

beforeEach(() => {
  feedHealth.getSourceDates.mockResolvedValue({ data: {}, error: null })
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <Coverage />
    </MemoryRouter>
  )

describe('Coverage: what Vigil does not cover', () => {
  it('names only jobs that are in the feed registry', () => {
    const named = COVERAGE.flatMap((area) => area.reads.map((source) => source.job))
    expect(named.length).toBeGreaterThan(20)
    for (const job of named) expect(JOBS_BY_ID, job).toHaveProperty([job])
  })

  it('names every scheduled job that reads a source', () => {
    const named = new Set(COVERAGE.flatMap((area) => area.reads.map((source) => source.job)))
    const exempt = new Set(NO_OUTSIDE_SOURCE)
    const missing = SCHEDULED_JOBS.map((job) => job.id).filter(
      (id) => !named.has(id) && !exempt.has(id)
    )
    expect(missing, 'scheduled jobs named nowhere on the page').toEqual([])
  })

  it('exempts only jobs that are in the registry and not also listed as sources', () => {
    const named = new Set(COVERAGE.flatMap((area) => area.reads.map((source) => source.job)))
    for (const job of NO_OUTSIDE_SOURCE) {
      expect(JOBS_BY_ID, job).toHaveProperty([job])
      expect(named.has(job), job).toBe(false)
    }
  })

  it('states that a claim is a claim, in those words', () => {
    renderPage()
    expect(
      screen.getAllByText(/A ransomware claim is a claim, never a confirmed breach\./).length
    ).toBeGreaterThan(0)
  })

  it('shows each cadence from the registry, not from the page', () => {
    renderPage()
    const expected = describeInterval(JOBS_BY_ID.ransomlook.intervalMinutes)
    const item = screen.getByText('RansomLook').closest('li')
    expect(item).toHaveTextContent(`(${expected})`)
  })

  it('shows a dated note under the source it is about', () => {
    renderPage()
    const noted = COVERAGE.flatMap((area) => area.reads).filter((source) => source.note)
    for (const source of noted) {
      expect(source.note, source.name).toMatch(/\b20\d\d\b/)
      expect(screen.getByText(source.name).closest('li')).toHaveTextContent(source.note)
    }
  })

  it('has a heading for every area, and links to the licences', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('What Vigil does not cover')
    for (const area of COVERAGE) {
      expect(screen.getByRole('heading', { level: 2, name: area.title })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Sources' })).toHaveAttribute('href', '/sources')
  })

  it('says when a source last changed and when it was last checked', async () => {
    feedHealth.getSourceDates.mockResolvedValue({
      data: {
        'ofac-sdn': {
          changedAt: '2026-12-18T16:32:24Z',
          publishedOn: null,
          checkedAt: '2026-12-29T18:16:09Z',
        },
        ransomwhere: {
          changedAt: null,
          publishedOn: '2024-10-27',
          checkedAt: '2026-12-29T18:45:00Z',
        },
      },
      error: null,
    })
    renderPage()
    expect(await screen.findAllByText(/The source last changed on/)).toHaveLength(2)
    const ofac = screen.getByText('OFAC').closest('li')
    expect(ofac).toHaveTextContent(/last changed on .*18.*2026/)
    expect(ofac).toHaveTextContent(/Vigil last checked it on .*29.*2026/)
    // A plain day stays that day in every time zone.
    expect(screen.getByText('Ransomwhere').closest('li')).toHaveTextContent(/27.*2024/)
  })

  it('shows the page without the dates when they cannot be read', async () => {
    feedHealth.getSourceDates.mockRejectedValue(new Error('offline'))
    renderPage()
    expect(await screen.findByText('OFAC')).toBeInTheDocument()
    expect(screen.queryByText(/The source last changed on/)).toBeNull()
  })

  it('every area says what it leaves out', () => {
    for (const area of COVERAGE) expect(area.gaps.length, area.id).toBeGreaterThan(0)
  })
})
