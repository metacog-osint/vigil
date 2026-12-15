import { NavLink, Link } from 'react-router-dom'

/** The sections open without an account, in the order the landing page lists them. */
export const OPEN_SECTIONS = [
  { to: '/', label: 'Overview', end: true },
  { to: '/actors', label: 'Groups' },
  { to: '/events', label: 'Claims' },
  { to: '/vulnerabilities', label: 'Vulnerabilities' },
  { to: '/iocs', label: 'Indicators' },
  { to: '/trends', label: 'Trends' },
  { to: '/sources', label: 'Sources' },
]

const linkClass = ({ isActive }) =>
  `inline-flex min-h-[24px] items-center px-2 py-1 rounded ${
    isActive ? 'text-white bg-gray-800' : 'text-gray-400 hover:text-white'
  }`

/** The section links on the pages open without an account. */
export default function PublicNav() {
  return (
    <header className="border-b border-gray-800 bg-gray-950 px-4 py-2">
      <nav
        aria-label="Vigil sections"
        className="max-w-7xl mx-auto flex flex-wrap items-center gap-x-1 gap-y-1 text-sm"
      >
        <Link to="/" className="mr-3 font-bold text-cyber-accent">
          VIGIL
        </Link>
        {OPEN_SECTIONS.map((s) => (
          <NavLink key={s.to} to={s.to} end={s.end} className={linkClass}>
            {s.label}
          </NavLink>
        ))}
        <Link
          to="/auth?mode=login"
          className="ml-auto inline-flex min-h-[24px] items-center px-2 py-1 text-gray-400 hover:text-white"
        >
          Sign in
        </Link>
      </nav>
    </header>
  )
}
