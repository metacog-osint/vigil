/**
 * The sections a visitor opens without an account. Signed out, each page must
 * render, leave out watch, save and export, and read nothing that belongs to
 * an account.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { DemoProvider } from '../../contexts/DemoContext'

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: null, loading: false }) }))

const ACTOR = {
  id: 'a1',
  name: 'Qilin',
  source: 'ransomware.live',
  actor_type: 'ransomware',
  description: 'written by the source',
  ttps: ['T1486'],
  aliases: ['agenda'],
  trend_status: 'STABLE',
  incidents_7d: 5,
  incidents_prev_7d: 4,
  status: 'active',
}

const api = vi.hoisted(() => ({
  threatActors: {
    getAll: vi.fn(),
    getTrendSummary: vi.fn(async () => ({ escalating: 1, stable: 2, declining: 0 })),
    getOriginCountries: vi.fn(async () => ({ data: [] })),
    getByIdOrName: vi.fn(),
  },
  countries: { getCoverage: vi.fn(async () => ({ data: [] })) },
  incidents: { getRecent: vi.fn(async () => ({ data: [] })) },
  publicClaims: {
    forActor: vi.fn(async () => ({
      data: [{ id: 'c1', victim: 'hxxps://t.me/x', date: '2026-12-13', sector: null }],
    })),
    datesForActor: vi.fn(),
    list: vi.fn(),
    since: vi.fn(),
    datesAndGroups: vi.fn(),
    namesFor: vi.fn(async () => ({})),
    activeGroups: vi.fn(async () => [{ id: 'a1', name: 'Qilin', claims: 3 }]),
  },
  savedSearches: { getAll: vi.fn(async () => ({ data: [] })) },
  orgProfile: { get: vi.fn(async () => null) },
  relevance: { calculateActorScore: vi.fn(() => 0) },
  subscribeToTable: vi.fn(() => () => {}),
  watchlists: { getAll: vi.fn(), containing: vi.fn() },
  profiles: {
    getActorProfile: vi.fn(async () => ({ tools: [], sites: [], sanctions: [], takedowns: [] })),
  },
  correlations: {
    getActorCorrelations: vi.fn(async () => ({ techniques: [], vulnerabilities: [], iocs: [] })),
  },
  iocs: {
    getRecent: vi.fn(async () => ({ data: [] })),
    getRecentlySeen: vi.fn(async () => ({ data: [] })),
    search: vi.fn(async () => ({ data: [] })),
  },
  publicHome: {
    summary: vi.fn(async () => ({ day: '2026-12-13', claims: 2, groups: 2, top: null })),
    surgeGroups: vi.fn(async () => []),
    kevSince: vi.fn(async () => []),
  },
  PUBLIC_CLAIMS_PAGE: 50,
}))
vi.mock('../../lib/supabase', () => api)

import ThreatActors from '../ThreatActors'
import IOCs from '../IOCs'
import Claims from '../open/Claims'

function at(path, routePath, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DemoProvider>
        <Routes>
          <Route path={routePath} element={element} />
        </Routes>
      </DemoProvider>
    </MemoryRouter>
  )
}

describe('open sections, signed out', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.threatActors.getAll.mockResolvedValue({ data: [ACTOR], count: 1, error: null })
    api.threatActors.getByIdOrName.mockResolvedValue({ data: ACTOR, error: null })
  })

  it('a group page opens, without watch, save or export, and reads nothing personal', async () => {
    at('/actors/a1', '/actors/:actorKey', <ThreatActors />)

    expect((await screen.findAllByText('hxxps://t.me/x')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Export')).toBeNull()
    expect(screen.queryByText('Saved Filters')).toBeNull()
    expect(screen.queryByRole('button', { name: /watchlist/i })).toBeNull()
    expect(screen.queryByText('written by the source')).toBeNull()
    expect(screen.queryByText('T1486')).toBeNull()
    expect(screen.getAllByText(/not allow serving them again/).length).toBeGreaterThan(0)

    await waitFor(() =>
      expect(api.profiles.getActorProfile).toHaveBeenCalledWith('a1', { publicView: true })
    )
    expect(api.correlations.getActorCorrelations).toHaveBeenCalledWith('a1', { publicView: true })
    expect(api.publicClaims.forActor).toHaveBeenCalledWith('a1')
    expect(api.incidents.getRecent).not.toHaveBeenCalled()
    expect(api.savedSearches.getAll).not.toHaveBeenCalled()
    expect(api.orgProfile.get).not.toHaveBeenCalled()
    expect(api.subscribeToTable).not.toHaveBeenCalled()
    expect(api.watchlists.getAll).not.toHaveBeenCalled()
  })

  it('an unusual group says how much of its week arrived on one day', async () => {
    // The page takes the group from the loaded list before it looks one up
    const unusual = { ...ACTOR, surge: true, surge_window_end: '2026-12-28' }
    api.threatActors.getAll.mockResolvedValue({ data: [unusual], count: 1, error: null })
    api.threatActors.getByIdOrName.mockResolvedValue({ data: unusual, error: null })
    api.publicClaims.datesForActor.mockResolvedValue([
      ...Array.from({ length: 5 }, () => ({ discovered_date: '2026-12-22' })),
      { discovered_date: '2026-12-24' },
      { discovered_date: '2026-12-28' },
    ])
    at('/actors/a1', '/actors/:actorKey', <ThreatActors />)

    expect(
      (await screen.findAllByText(/5 of 7 claims in the 7 days to 28 Dec arrived on 22 Dec/)).length
    ).toBeGreaterThan(0)
    expect(api.publicClaims.datesForActor).toHaveBeenCalledWith('a1', {
      from: '2026-12-22',
      to: '2026-12-28',
    })
  })

  it('indicators open on search only, with no export, and search a value passed in', async () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/iocs', search: '?tab=custom', state: { q: '8.8.8.8' } }]}
      >
        <DemoProvider>
          <Routes>
            <Route path="/iocs" element={<IOCs />} />
          </Routes>
        </DemoProvider>
      </MemoryRouter>
    )

    await waitFor(() => expect(api.iocs.search).toHaveBeenCalledWith('8.8.8.8', null, null))
    expect(api.iocs.getRecentlySeen).toHaveBeenCalledWith(50)
    expect(api.iocs.getRecent).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'My IOCs' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Bulk Search' })).toBeNull()
    expect(screen.queryByText(/^Export/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/auth?mode=login'
    )
  })

  it('claims list the week of RansomLook rows, filter on the page, and offer no export', async () => {
    const claim = (id, actorId, actor, victim, date) => ({ id, actorId, actor, victim, date })
    api.publicClaims.since.mockResolvedValue([
      claim('c1', 'a1', 'Qilin', 'hxxp://abc[.]onion', '2026-12-13'),
      claim('c2', 'a2', 'pear', 'Example Ltd', '2026-12-12'),
    ])
    const row = (date, actor) => ({ discovered_date: date, actor_id: actor })
    api.publicClaims.datesAndGroups.mockResolvedValue([
      row('2026-12-01', 'a1'),
      row('2026-12-12', 'a2'),
      row('2026-12-13', 'a1'),
    ])
    at('/events?view=ransomware', '/events', <Claims />)

    expect(await screen.findByText('hxxp://abc[.]onion')).toBeInTheDocument()
    expect(api.publicClaims.since).toHaveBeenCalledWith('2026-12-07')
    expect(api.publicClaims.datesAndGroups).toHaveBeenCalledWith({
      from: '2026-11-30',
      to: '2026-12-14',
    })
    expect(screen.getByText('2 claims')).toBeInTheDocument()
    expect(screen.getByText(/leak sites showed/).textContent).toMatch(
      /2 victim claims.*against 1 in the 7 days before/
    )
    expect(screen.getAllByRole('link', { name: 'Qilin' })[0]).toHaveAttribute('href', '/actors/a1')

    fireEvent.change(screen.getByLabelText('Find a victim'), { target: { value: 'example' } })
    expect(screen.getByText('1 of 2 claims')).toBeInTheDocument()
    expect(screen.queryByText('hxxp://abc[.]onion')).toBeNull()
    expect(screen.queryByText(/export/i, { selector: 'button' })).toBeNull()
  })
})
