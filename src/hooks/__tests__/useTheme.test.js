import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTheme, THEME_KEY } from '../useTheme'

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })

  it('follows the system until the reader chooses, then saves the choice', () => {
    const { result } = renderHook(() => useTheme())
    expect(document.documentElement.dataset.theme).toBeUndefined()
    const before = result.current.isDark
    act(() => result.current.toggle())
    const chosen = before ? 'light' : 'dark'
    expect(result.current.isDark).toBe(!before)
    expect(document.documentElement.dataset.theme).toBe(chosen)
    expect(localStorage.getItem(THEME_KEY)).toBe(chosen)
  })
})
