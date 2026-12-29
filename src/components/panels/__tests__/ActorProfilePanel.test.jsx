import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import ActorProfilePanel from '../ActorProfilePanel'

const getActorProfile = vi.fn()
vi.mock('../../../lib/supabase', () => ({
  profiles: { getActorProfile: (...args) => getActorProfile(...args) },
}))

const EMPTY = { tools: [], sites: [], sanctions: [], takedowns: [] }

describe('ActorProfilePanel', () => {
  beforeEach(() => {
    getActorProfile.mockReset()
    getActorProfile.mockResolvedValue(EMPTY)
  })

  it('groups tooling by category', async () => {
    getActorProfile.mockResolvedValue({
      ...EMPTY,
      tools: [
        { tool_name: 'Mimikatz', category: 'Offsec' },
        { tool_name: 'vssadmin', category: 'LOLBAS' },
      ],
    })
    render(<ActorProfilePanel actorId="a1" />)

    expect(await screen.findByText('Tooling (2)')).toBeInTheDocument()
    expect(screen.getByText('Offsec')).toBeInTheDocument()
    expect(screen.getByText('Mimikatz')).toBeInTheDocument()
  })

  it('shows an OFAC designation with its programs', async () => {
    getActorProfile.mockResolvedValue({
      ...EMPTY,
      sanctions: [
        {
          entity_uid: '27307',
          entity_name: 'LAZARUS GROUP',
          programs: ['DPRK3'],
          match_basis: 'name',
        },
      ],
    })
    render(<ActorProfilePanel actorId="a1" />)

    expect(await screen.findByText('OFAC DESIGNATED')).toBeInTheDocument()
    expect(screen.getByText(/Matched on the designated entity name/)).toBeInTheDocument()
  })

  it('reports how many leak sites were reachable at the last check', async () => {
    getActorProfile.mockResolvedValue({
      ...EMPTY,
      sites: [
        { fqdn: 'aaa.onion', available: true },
        { fqdn: 'bbb.onion', available: false },
      ],
    })
    render(<ActorProfilePanel actorId="a1" />)

    expect(await screen.findByText('Leak sites (2, 1 reachable)')).toBeInTheDocument()
    // Defanged, and text rather than a link
    expect(screen.getByText('aaa[.]onion')).toBeInTheDocument()
    expect(screen.queryByText('aaa.onion')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('asks for no tooling or leak sites in the public view, and credits only what it shows', async () => {
    render(<ActorProfilePanel actorId="a1" publicView />)
    await waitFor(() => expect(getActorProfile).toHaveBeenCalledWith('a1', { publicView: true }))
  })

  const CRONOS = {
    event_date: '2024-02-20',
    kind: 'law_enforcement_seizure',
    operation_name: 'Operation Cronos',
    authorities: ['NCA', 'FBI'],
    summary: 'Leak site and affiliate servers seized',
    source_url: 'https://www.nationalcrimeagency.gov.uk/example',
    source_title: 'NCA announcement',
  }

  it('shows a takedown with its operation and source', async () => {
    getActorProfile.mockResolvedValue({ ...EMPTY, takedowns: [CRONOS] })
    render(<ActorProfilePanel actorId="a1" lastVictim="2023-01-01" />)

    expect(await screen.findByText('DISRUPTED BY LAW ENFORCEMENT')).toBeInTheDocument()
    expect(screen.getByText(/Operation Cronos/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /NCA announcement/ })).toHaveAttribute(
      'href',
      CRONOS.source_url
    )
  })

  // The case a reader is most likely to get wrong: seized, and still going.
  it('distinguishes a group that resumed after the seizure', async () => {
    getActorProfile.mockResolvedValue({ ...EMPTY, takedowns: [CRONOS] })
    render(<ActorProfilePanel actorId="a1" lastVictim="2026-09-18" />)

    expect(await screen.findByText('SEIZED, THEN RESUMED')).toBeInTheDocument()
    expect(screen.getByText(/still counted as active/)).toBeInTheDocument()
  })

  it('renders nothing for an actor with no profile data', async () => {
    const { container } = render(<ActorProfilePanel actorId="a1" />)
    await waitFor(() => expect(getActorProfile).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
