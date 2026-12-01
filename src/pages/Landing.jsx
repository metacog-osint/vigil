/**
 * Public Landing Page
 *
 * Visitors see real figures from the database. Anything beyond this page asks
 * them to sign in. Sample data opens only from the labelled demo button.
 */

import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDemo } from '../contexts/DemoContext'
import { landing } from '../lib/supabase'
import { formatDistanceToNow } from 'date-fns'
import { glossaryUrl, trendTerm } from '../lib/plainTerms'
import ReliabilityLabel from '../components/badges/ReliabilityLabel'

// Formatting for the live snapshot. Nothing on this page is invented: every
// figure comes from the database, and a section that cannot load shows nothing
// rather than a placeholder number.

function compact(n) {
  if (n === null || n === undefined) return null
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 10000) return Math.round(n / 1000) + 'k'
  return n.toLocaleString()
}

function sinceDate(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return formatDistanceToNow(d, { addSuffix: true })
}

const ACRONYMS = new Set(['apt', 'ics', 'ot', 'iot'])

function titleCase(value) {
  if (!value) return null
  if (ACRONYMS.has(value.toLowerCase())) return value.toUpperCase()
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const NAV_ITEMS = [
  { icon: '📊', label: 'Dashboard', active: true },
  { icon: '👤', label: 'Threat Actors' },
  { icon: '🔴', label: 'Incidents' },
  { icon: '⚠️', label: 'Vulnerabilities' },
  { icon: '🔍', label: 'Indicator Search' },
  { icon: '📈', label: 'Trends' },
]

// The cards count leak-site claims. An espionage type on such a row can come from a
// name shared with a state-linked group's record, so it is not shown as the group's type.
const STATE_TYPES = new Set(['apt', 'nation-state'])

function claimantType(value) {
  if (value && STATE_TYPES.has(value.toLowerCase())) return 'Type unconfirmed'
  return titleCase(value) || 'Unknown type'
}

// Some leak sites post a numbered label in place of the victim's name
const WITHHELD_NAME = /^Company #\d+$/

function TrendBadge({ trend }) {
  const styles = {
    ESCALATING: 'bg-red-900/50 text-red-400 border-red-700/50',
    STABLE: 'bg-yellow-900/50 text-yellow-400 border-yellow-700/50',
    DECLINING: 'bg-green-900/50 text-green-400 border-green-700/50',
  }
  const icons = { ESCALATING: '↑', STABLE: '→', DECLINING: '↓' }

  return (
    <span
      className={`px-2 py-0.5 text-xs rounded border ${styles[trend]}`}
      title={trendTerm(trend).hint}
    >
      {icons[trend]} {trendTerm(trend).label}
    </span>
  )
}

function Sidebar({ onNavClick }) {
  return (
    <div className="hidden lg:flex w-56 shrink-0 bg-gray-900 border-r border-gray-800 flex-col">
      {/* Logo */}
      <div className="p-4 border-b border-gray-800">
        <div className="text-xl font-bold text-cyber-accent">VIGIL</div>
        <div className="text-xs text-gray-500">Threat Intelligence</div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map((item, i) => (
          <button
            key={i}
            onClick={() => onNavClick(item.label)}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
              item.active
                ? 'bg-cyber-accent/10 text-cyber-accent'
                : 'text-gray-400 hover:bg-gray-800 hover:text-white'
            }`}
          >
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Bottom CTA */}
      <div className="p-4 border-t border-gray-800">
        <Link
          to="/auth?mode=register"
          className="block w-full py-2 px-4 bg-cyber-accent text-black text-sm font-medium rounded-lg text-center hover:bg-cyber-accent/90 transition-colors"
        >
          Create Free Account
        </Link>
        <p className="text-xs text-gray-500 text-center mt-2">Full access. No credit card.</p>
      </div>
    </div>
  )
}

function SearchBar({ onSearch }) {
  const [query, setQuery] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    onSearch(query)
  }

  return (
    <form onSubmit={handleSubmit} className="relative">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search groups, flaws (CVEs), indicators, victim claims..."
        className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-cyber-accent/50"
      />
      <svg
        className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
        />
      </svg>
    </form>
  )
}

function StatsRow({ stats, loading }) {
  const cards = [
    {
      label: 'Groups tracked',
      hint: 'Threat actors on record',
      value: compact(stats?.totalActors),
      icon: '👤',
      color: 'text-purple-400',
    },
    {
      label: 'Victim claims (30 days)',
      hint: 'Incidents: leak-site claims, last 30 days',
      value: compact(stats?.incidents30d),
      icon: '🔴',
      color: 'text-red-400',
    },
    {
      label: 'Exploited flaws',
      hint: "KEV: CISA's Known Exploited Vulnerabilities",
      value: compact(stats?.kevTotal),
      icon: '⚠️',
      color: 'text-yellow-400',
    },
    {
      label: 'Indicators',
      hint: 'IOCs: indicators of compromise',
      value: compact(stats?.iocTotal),
      icon: '🔍',
      color: 'text-blue-400',
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((stat) => (
        <div key={stat.label} className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm mb-1">
            <span>{stat.icon}</span>
            <span title={stat.hint}>{stat.label}</span>
          </div>
          {loading ? (
            <div className="h-8 w-20 bg-gray-700/50 rounded animate-pulse" />
          ) : (
            <div className={`text-2xl font-bold ${stat.color}`}>{stat.value ?? '—'}</div>
          )}
        </div>
      ))}
    </div>
  )
}

function CardShell({ title, hint, onExplore, children }) {
  return (
    <div className="bg-gray-800/50 border border-gray-700 rounded-lg">
      <div className="p-4 border-b border-gray-700 flex items-center justify-between">
        <h3 className="font-medium text-white" title={hint}>
          {title}
        </h3>
        <button onClick={onExplore} className="text-xs text-cyber-accent hover:underline">
          View All →
        </button>
      </div>
      {children}
    </div>
  )
}

function RowSkeleton({ rows = 3 }) {
  return (
    <div className="divide-y divide-gray-700">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 space-y-2">
          <div className="h-4 w-1/2 bg-gray-700/50 rounded animate-pulse" />
          <div className="h-3 w-1/3 bg-gray-700/40 rounded animate-pulse" />
        </div>
      ))}
    </div>
  )
}

function EmptyRow({ children }) {
  return <div className="p-4 text-sm text-gray-500">{children}</div>
}

function EscalatingActors({ actors, loading, onExplore }) {
  return (
    <CardShell
      title="Threat actors busier than usual"
      hint="Escalating threat actors"
      onExplore={onExplore}
    >
      {loading ? (
        <RowSkeleton />
      ) : actors.length === 0 ? (
        <EmptyRow>No group is busier than usual right now.</EmptyRow>
      ) : (
        <div className="divide-y divide-gray-700">
          {actors.map((actor) => (
            <div
              key={actor.id}
              className="p-4 hover:bg-gray-800/50 transition-colors cursor-pointer"
              onClick={onExplore}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-white">{actor.name}</span>
                <TrendBadge trend={actor.trend_status} />
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-400">
                <span>{claimantType(actor.actor_type)}</span>
                <span>
                  {actor.incidents_7d} {actor.incidents_7d === 1 ? 'victim claim' : 'victim claims'}{' '}
                  this week
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </CardShell>
  )
}

function RecentIncidents({ incidents, loading, onExplore }) {
  return (
    <CardShell title="Recent victim claims" hint="Recent leak-site claims" onExplore={onExplore}>
      <p className="px-4 py-2 border-b border-gray-700 text-xs text-gray-400">
        Victims that groups name on their own websites (
        <a
          href={glossaryUrl('leak-site')}
          className="text-cyan-400 underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          leak sites
        </a>
        ). Claims are unverified.
        {incidents.slice(0, 4).some((i) => WITHHELD_NAME.test(i.victim)) &&
          ' A name such as “Company #12” is the label the leak site itself posted, with no victim named.'}
      </p>
      {loading ? (
        <RowSkeleton />
      ) : incidents.length === 0 ? (
        <EmptyRow>No claims recorded yet.</EmptyRow>
      ) : (
        <div className="divide-y divide-gray-700">
          {incidents.slice(0, 4).map((incident) => (
            <div
              key={incident.id}
              className="p-4 hover:bg-gray-800/50 transition-colors cursor-pointer"
              onClick={onExplore}
            >
              <div className="flex items-center justify-between mb-1 gap-2">
                <span className="font-medium text-white truncate">{incident.victim}</span>
                <span className="text-xs text-gray-500 shrink-0">{sinceDate(incident.date)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <ReliabilityLabel kind="incident" row={incident} />
                {incident.actor && <span className="text-red-400">{incident.actor}</span>}
                {/* Sector and country appear only when the source supplied them */}
                {incident.sector && (
                  <>
                    <span className="text-gray-500">•</span>
                    <span className="text-gray-400">{titleCase(incident.sector)}</span>
                  </>
                )}
                {incident.country && (
                  <>
                    <span className="text-gray-500">•</span>
                    <span className="text-gray-400">{incident.country}</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </CardShell>
  )
}

function KEVList({ kev, loading, onExplore }) {
  return (
    <CardShell
      title="Flaws attackers are using"
      hint="Known Exploited Vulnerabilities (CISA KEV)"
      onExplore={onExplore}
    >
      {loading ? (
        <RowSkeleton />
      ) : kev.length === 0 ? (
        <EmptyRow>No exploited flaws loaded.</EmptyRow>
      ) : (
        <div className="divide-y divide-gray-700">
          {kev.map((vuln) => (
            <div
              key={vuln.cve}
              className="p-4 hover:bg-gray-800/50 transition-colors cursor-pointer"
              onClick={onExplore}
            >
              <div className="flex items-center justify-between mb-1 gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-sm text-yellow-400">{vuln.cve}</span>
                  <ReliabilityLabel kind="vulnerability" row={{ kev_date: vuln.added }} />
                </span>
                {vuln.ransomware && (
                  <span className="px-2 py-0.5 text-xs rounded border bg-red-900/50 text-red-400 border-red-700/50">
                    Ransomware
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-gray-400 truncate">{vuln.subject || 'See advisory'}</span>
                {/* EPSS exists for some entries only; no score is invented */}
                {vuln.epss !== null && vuln.epss !== undefined && (
                  <span className="text-orange-400 shrink-0">
                    <abbr title="Exploit Prediction Scoring System: FIRST's estimated chance of use in the next 30 days">
                      EPSS
                    </abbr>{' '}
                    {(Number(vuln.epss) * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </CardShell>
  )
}

function QuickIOCCheck({ onExplore }) {
  const [ioc, setIoc] = useState('')

  const handleCheck = (e) => {
    e.preventDefault()
    onExplore()
  }

  return (
    <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
      <h3 className="font-medium text-white mb-3" title="Quick IOC check">
        Quick indicator check
      </h3>
      <form onSubmit={handleCheck}>
        <div className="flex gap-2">
          <input
            type="text"
            value={ioc}
            onChange={(e) => setIoc(e.target.value)}
            placeholder="Enter IP, hash, or domain..."
            className="flex-1 bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyber-accent/50"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-cyber-accent text-black text-sm font-medium rounded hover:bg-cyber-accent/90 transition-colors"
          >
            Check
          </button>
        </div>
      </form>
      <p className="text-xs text-gray-500 mt-2">
        Search indicators from ThreatFox, URLhaus, MalwareBazaar and more.
      </p>
    </div>
  )
}

function TopBanner() {
  return (
    <div className="bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 border-b border-gray-700">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-300">
            <span className="text-cyber-accent font-medium">Live threats.</span> Deep history.{' '}
            <span className="text-white">Full context.</span>
          </span>
          <span className="hidden sm:inline text-gray-500">|</span>
          {/* This page reads the live database, so it must not claim otherwise. */}
          <span className="hidden sm:inline text-sm text-gray-400">Live data, updated hourly</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/auth?mode=login"
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            Sign In
          </Link>
          <Link
            to="/auth?mode=register"
            className="px-4 py-1.5 bg-cyber-accent text-black text-sm font-medium rounded-lg hover:bg-cyber-accent/90 transition-colors"
          >
            Create Free Account
          </Link>
        </div>
      </div>
    </div>
  )
}

const EMPTY_SNAPSHOT = { stats: null, escalating: [], incidents: [], kev: [] }

const METHOD_URL = 'https://github.com/metacog-osint/vigil/blob/main/doctrine/method.md'

// Plain language (ideas#264): one caveat line, then the page's terms, tap to open.
// Each term links to its entry in The Intelligence Company's glossary.
const TERMS = [
  [
    'Victim claims, incidents',
    'victim-claim',
    'Victims that ransomware and extortion groups claim on their own leak sites. Each is a claim by a criminal, not a confirmed breach.',
  ],
  [
    'Groups, threat actors, APT',
    'threat-actor',
    'The groups Vigil tracks. An APT (advanced persistent threat) is a long-running group, often state-linked, that spies or sabotages rather than extorts.',
  ],
  [
    'Busier than usual (escalating)',
    'escalation',
    "A group claiming unusually many victims for itself: at least 5 on at least 3 days in the last 7, a count with under a 1 in 100 chance at the group's own 8 weeks before. Unusual, not a warning.",
  ],
  [
    'Exploited flaws, KEV',
    'kev',
    "CISA's Known Exploited Vulnerabilities catalog: flaws the US Cybersecurity and Infrastructure Security Agency has seen attackers use.",
  ],
  [
    'CVE-2026-76466',
    'cve',
    'A CVE id: the public catalogue number of one software flaw (year, then number).',
  ],
  [
    'EPSS 3.7%',
    'epss',
    "FIRST's Exploit Prediction Scoring System: its model's estimated chance that the flaw is exploited in the next 30 days. FIRST's estimate, not Vigil's.",
  ],
  [
    'Indicators, IOC',
    'threat-indicator',
    'Indicators of compromise: addresses, domains, URLs and file hashes that feeds such as ThreatFox, URLhaus and MalwareBazaar (abuse.ch) tie to malicious activity.',
  ],
]

function PageTerms() {
  return (
    <div className="text-sm">
      <p className="text-gray-400">
        Claims and counts are as each source publishes them; a claim is not a confirmed attack.{' '}
        <a
          href={METHOD_URL}
          className="text-cyan-400 underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          How Vigil reads them
        </a>
        .
      </p>
      <details className="mt-2 max-w-3xl">
        <summary className="cursor-pointer py-1.5 text-gray-300 min-h-[24px]">
          Terms on this page
        </summary>
        <dl className="mt-1">
          {TERMS.map(([term, glossaryId, text]) => (
            <div key={term} className="mt-2">
              <dt className="font-semibold text-gray-200">
                <a
                  href={glossaryUrl(glossaryId)}
                  className="hover:text-cyan-400 hover:underline"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {term}
                </a>
              </dt>
              <dd className="text-gray-400">{text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

function DashboardContent({ onExplore }) {
  // The landing page reads the live database as an anonymous visitor. If the
  // request fails the sections stay empty rather than showing invented figures.
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    landing
      .getSnapshot()
      .then((data) => {
        if (!cancelled) setSnapshot(data)
      })
      .catch(() => {
        if (!cancelled) setSnapshot(EMPTY_SNAPSHOT)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-6">
      {/* Search */}
      <SearchBar onSearch={onExplore} />

      {/* Stats */}
      <StatsRow stats={snapshot.stats} loading={loading} />
      <PageTerms />

      {/* Main Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        <EscalatingActors actors={snapshot.escalating} loading={loading} onExplore={onExplore} />
        <RecentIncidents incidents={snapshot.incidents} loading={loading} onExplore={onExplore} />
      </div>

      {/* Bottom Row */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <KEVList kev={snapshot.kev} loading={loading} onExplore={onExplore} />
        </div>
        <QuickIOCCheck onExplore={onExplore} />
      </div>
    </div>
  )
}

export default function Landing() {
  const { enterDemoMode } = useDemo()

  const navigate = useNavigate()

  const handleExplore = () => {
    navigate('/auth?mode=login')
  }

  const handleNavClick = (label) => {
    if (label !== 'Dashboard') navigate('/auth?mode=login')
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Top Banner */}
      <TopBanner />

      {/* Main Layout */}
      <div className="flex-1 flex">
        {/* Sidebar */}
        <Sidebar onNavClick={handleNavClick} />

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-auto">
          <div className="max-w-6xl mx-auto">
            {/* Page Header */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-white">Threat Intelligence Dashboard</h1>
              <p className="text-gray-400 text-sm mt-1">
                Ransomware, state-linked hacking groups (
                <abbr title="advanced persistent threats">APTs</abbr>) and new threats, updated
                hourly
              </p>
            </div>

            {/* Dashboard Content */}
            <DashboardContent onExplore={handleExplore} />

            {/* Bottom CTA */}
            <div className="mt-12 text-center py-8 border-t border-gray-800">
              <h2 className="text-xl font-semibold text-white mb-2">
                Ready to explore the full platform?
              </h2>
              <p className="text-gray-400 mb-4">
                Create a free account for full access to all threat data, alerts, and exports.
              </p>
              <div className="flex items-center justify-center gap-4">
                <Link
                  to="/auth?mode=register"
                  className="px-6 py-3 bg-cyber-accent text-black font-semibold rounded-lg hover:bg-cyber-accent/90 transition-colors"
                >
                  Create Free Account
                </Link>
                <button
                  onClick={enterDemoMode}
                  className="px-6 py-3 bg-gray-800 text-white font-medium rounded-lg hover:bg-gray-700 transition-colors border border-gray-700"
                >
                  Explore a demo with sample data
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
