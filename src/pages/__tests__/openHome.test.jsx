/** The overview page: the reading, chart and tables come from the public reads. */
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DemoProvider } from '../../contexts/DemoContext'
import Home from '../open/Home'

const api = vi.hoisted(() => ({
  publicHome: {
    summary: vi.fn(async () => ({
      day: '2026-12-13',
      claims: 28,
      groups: 13,
      top: { claims: 5, groups: [{ name: 'Qilin' }] },
      dataAsOf: '2026-12-14T22:45:41Z',
    })),
    surgeGroups: vi.fn(async () => [
      {
        id: 'b',
        name: 'braincipher',
        claims7d: 23,
        days7d: 3,
        usualWeek: 3.25,
        newGroup: false,
        windowEnd: '2026-12-13',
        flaggedAt: '2026-12-10T00:15:00Z',
      },
      {
        id: 'p',
        name: 'pear',
        claims7d: 9,
        days7d: 3,
        usualWeek: null,
        newGroup: true,
        flaggedAt: null,
      },
    ]),
    kevSince: vi.fn(async () => [
      {
        cve_id: 'CVE-2026-0342',
        kev_date: '2026-12-10',
        epss_score: 0.016,
        ransomware_campaign_use: false,
        vendor: 'Palo Alto Networks',
        product: 'PAN-OS',
      },
    ]),
  },
  publicClaims: {
    datesAndGroups: vi.fn(async () => [
      { discovered_date: '2026-12-13', actor_id: 'q' },
      { discovered_date: '2026-12-07', actor_id: 'b' },
      { discovered_date: '2026-12-06', actor_id: 'b' },
    ]),
    list: vi.fn(async () => ({
      data: [
        { id: 'c1', actorId: 'q', actor: 'Qilin', victim: 'example[.]com', date: '2026-12-14' },
      ],
      error: null,
    })),
  },
}))
vi.mock('../../lib/supabase', () => api)

describe('overview page', () => {
  it('reads the day, the unusual groups and the KEV listings into one sentence, with the weekly chart below', async () => {
    render(
      <MemoryRouter>
        <DemoProvider>
          <Home />
        </DemoProvider>
      </MemoryRouter>
    )
    const reading = await screen.findByText(/new victim claims/)
    expect(reading.closest('p').textContent).toMatch(
      /28 new victim claims on 13 Dec 2026, from 13 groups; Qilin posted the most \(5\)\. Two groups are unusual against their own last 8 weeks: braincipher and pear\. CISA has listed 1 more exploited vulnerabilities since 7 Dec\. Claims are unverified\./
    )
    expect(api.publicHome.kevSince).toHaveBeenCalledWith('2026-12-07')
    expect(screen.getByText(/^Claims data as of/).closest('.tic-reading')).not.toBeNull()
    expect(api.publicClaims.datesAndGroups).toHaveBeenCalledWith({
      from: '2026-09-14',
      to: '2026-12-14',
    })
    const chart = await screen.findByRole('slider', { name: /^Claims per week/ })
    expect(chart).toHaveAttribute('aria-valuetext', '2 claims, 7 Dec to 13 Dec 2026')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(chart).toHaveAttribute('aria-valuetext', '1 claim, 30 Nov to 6 Dec 2026')
    expect(screen.getByText(/the cause is not known/)).toBeInTheDocument()
    expect(screen.getByText('about 3.3')).toBeInTheDocument()
    expect(screen.getByText('1 of 1 on 7 Dec')).toBeInTheDocument()
    expect(screen.getByText('Not available')).toBeInTheDocument()
    expect(screen.getByText('New group')).toBeInTheDocument()
    expect(screen.getAllByText('10 Dec')).toHaveLength(2)
    expect(screen.getByText('example[.]com')).toBeInTheDocument()
    expect(screen.getAllByText('1.6%')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'braincipher' })).toHaveAttribute('href', '/actors/b')
  })
})
