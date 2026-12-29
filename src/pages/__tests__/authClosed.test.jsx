import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DemoProvider, useDemo } from '../../contexts/DemoContext'
import DemoBanner from '../../components/demo/DemoBanner'
import Auth from '../Auth'

vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: {} } }))

function DemoState() {
  return <output data-testid="demo">{String(useDemo().isDemoMode)}</output>
}

const open = (address) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <DemoProvider>
        <DemoBanner />
        <Auth />
        <DemoState />
      </DemoProvider>
    </MemoryRouter>
  )

describe('new accounts are closed', () => {
  it('says so on the register address, and shows no form', () => {
    open('/auth?mode=register')
    expect(screen.getByRole('heading', { name: 'New accounts are closed' })).toBeInTheDocument()
    expect(screen.queryByLabelText(/email address/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /create|continue with/i })).not.toBeInTheDocument()
  })

  it('still lets a person with an account sign in', () => {
    open('/auth?mode=register')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByText(/New accounts are closed for now/)).toBeInTheDocument()
  })

  it('opens the demo, whose banner offers no account', () => {
    open('/auth?mode=register')
    fireEvent.click(screen.getByRole('button', { name: 'Explore a demo with sample data' }))
    expect(screen.getByTestId('demo')).toHaveTextContent('true')
    expect(screen.queryByText(/create free account|sign up/i)).not.toBeInTheDocument()
  })
})
