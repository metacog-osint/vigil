import { Link, NavLink } from 'react-router-dom'
import TimeSettingsButton from '../common/TimeSettingsButton'
import { useTheme } from '../../hooks/useTheme'

/** The sections open to everyone, in the header's order. Method is the page on coverage and limits. */
export const SITE_SECTIONS = [
  { to: '/', label: 'Overview', end: true },
  { to: '/actors', label: 'Groups' },
  { to: '/events', label: 'Claims' },
  { to: '/vulnerabilities', label: 'Vulnerabilities' },
  { to: '/iocs', label: 'Indicators' },
  { to: '/trends', label: 'Trends' },
  { to: '/sources', label: 'Sources' },
  { to: '/coverage', label: 'Method' },
]

/**
 * The suite header: Vigil's name and its layer, the settings (time, theme) and Sign in, then the sections.
 * Header rows hold navigation and settings only; data links are in the footer.
 */
export default function SiteHeader() {
  const { isDark, toggle } = useTheme()
  return (
    <header className="top">
      <div className="wrap top-row">
        <div className="brand">
          <Link className="name" to="/">
            Vigil
          </Link>
          <a className="tic-layer" href="https://theintelligence.company/#layers">
            Cyberspace layer
          </a>
        </div>
        <div className="tools" role="group" aria-label="Settings">
          <TimeSettingsButton />
          <button type="button" className="tool-link" onClick={toggle}>
            {isDark ? 'Light' : 'Dark'}
            <span className="theme-word">&nbsp;theme</span>
          </button>
          <Link className="tool-link" to="/auth?mode=login">
            Sign in
          </Link>
        </div>
        <nav className="site" aria-label="Vigil sections">
          {SITE_SECTIONS.map((s) => (
            <NavLink key={s.to} to={s.to} end={s.end}>
              {s.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  )
}
