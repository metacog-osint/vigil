import { useCallback, useEffect, useState } from 'react'

// The reader's theme: their system's setting, unless they chose one with the theme button. The choice is
// saved in this browser only; public/vigil-theme.js applies it before the page paints.
export const THEME_KEY = 'tic-theme'

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

function savedTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export function useTheme() {
  const [chosen, setChosen] = useState(savedTheme)
  const [system, setSystem] = useState(systemDark)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq?.addEventListener) return undefined
    const onChange = (event) => setSystem(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (chosen) document.documentElement.dataset.theme = chosen
    else delete document.documentElement.dataset.theme
  }, [chosen])

  const isDark = chosen ? chosen === 'dark' : system

  const toggle = useCallback(() => {
    const next = isDark ? 'light' : 'dark'
    setChosen(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // private browsing: the choice lasts for this page only
    }
  }, [isDark])

  return { isDark, toggle }
}
