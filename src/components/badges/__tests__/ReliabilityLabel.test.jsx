import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReliabilityLabel from '../ReliabilityLabel'

describe('ReliabilityLabel', () => {
  it('shows the plain label with the scheme word as hover text', () => {
    render(<ReliabilityLabel kind="incident" row={{ status: 'claimed' }} />)
    const label = screen.getByText('Unverified claim (posted by the group)')
    expect(label.getAttribute('title')).toMatch(/^Claimed: .*recorded status: claimed/)
  })

  it('renders nothing where the row has no basis for a label', () => {
    const { container } = render(<ReliabilityLabel kind="vulnerability" row={{}} />)
    expect(container.firstChild).toBeNull()
  })
})
