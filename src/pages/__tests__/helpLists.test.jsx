import { describe, it, expect } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Help from '../Help'

describe('Help lists', () => {
  it('puts every list item in a list, in every section', () => {
    const { container } = render(
      <MemoryRouter>
        <Help />
      </MemoryRouter>
    )
    let seen = 0
    for (const button of [...container.querySelectorAll('nav button')]) {
      fireEvent.click(button)
      for (const item of container.querySelectorAll('li')) {
        seen += 1
        expect(['UL', 'OL'], item.textContent).toContain(item.parentElement.tagName)
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})
