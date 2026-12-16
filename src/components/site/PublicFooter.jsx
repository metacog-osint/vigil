import { Link } from 'react-router-dom'
import LastCollected from '../common/LastCollected'
import { DATA_CREDITS, LICENSE_URL, REPO_URL } from '../common/SiteFooter'

/** The footer of the open pages: the data row (tic-shell.css), the credits the sources' licences require. */
export default function PublicFooter() {
  return (
    <footer className="wrap foot">
      <nav className="tic-data" aria-label="Data and downloads">
        <span className="tic-data-k">Data and downloads</span>
        <a href="/api/feed">Feed (GeoJSON)</a>
        <a href="/api/feed?format=atom">New items (Atom)</a>
        <a href="/api/feed?format=jsonfeed">New items (JSON Feed)</a>
        <a href="/api/summary">Daily summary (JSON)</a>
        <a href={REPO_URL}>Source code</a>
      </nav>
      <p>
        {DATA_CREDITS.map((credit, i) => (
          <span key={credit.label}>
            {i > 0 && ' '}
            {credit.label}:{' '}
            {credit.sources.map((s, j) => (
              <span key={s.name}>
                {j > 0 && ', '}
                <a href={s.url}>{s.name}</a> ({s.licence})
              </span>
            ))}
            .
          </span>
        ))}{' '}
        Exploited vulnerabilities: CISA KEV. Exploitation estimates: FIRST EPSS. ATT&amp;CK® © The
        MITRE Corporation, reproduced with permission. The code licence does not cover the data.
        Every source and its licence is on the <Link to="/sources">Sources</Link> page.
      </p>
      <p>
        Vigil, a project of The Intelligence Company. Code under <a href={LICENSE_URL}>AGPL-3.0</a>.{' '}
        <Link to="/terms">Terms</Link>. <Link to="/privacy">Privacy</Link>.{' '}
        <a href="https://theintelligence.company/tradecraft/">Tradecraft</a>. <LastCollected />
      </p>
    </footer>
  )
}
