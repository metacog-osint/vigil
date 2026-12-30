import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ profile: null }) }))
vi.mock('../settings/SettingsContent', () => ({ default: () => <p>General panel</p> }))
vi.mock('../settings/VendorsContent', () => ({ default: () => <p>Vendors panel</p> }))
vi.mock('../settings/ApiDocsContent', () => ({ default: () => <p>API panel</p> }))
vi.mock('../settings/AuditLogsContent', () => ({ default: () => <p>Audit panel</p> }))
vi.mock('../settings/OpsContent', () => ({ default: () => <p>Operations panel</p> }))

import SettingsLayout from '../SettingsLayout'

const open = (address) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <SettingsLayout />
    </MemoryRouter>
  )

describe('Settings tabs', () => {
  it('lists the tabs that have a panel', () => {
    open('/settings')
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'General',
      'Vendors',
      'API Docs',
      'Audit Logs',
    ])
    expect(screen.getByText('General panel')).toBeInTheDocument()
  })

  it('opens the tab named in the address', () => {
    open('/settings?tab=vendors')
    expect(screen.getByText('Vendors panel')).toBeInTheDocument()
  })

  it.each(['webhooks', 'chat', 'status', 'benchmarks'])(
    'shows General for a link to the %s tab, which is gone',
    (tab) => {
      open(`/settings?tab=${tab}`)
      expect(screen.getByText('General panel')).toBeInTheDocument()
    }
  )
})
