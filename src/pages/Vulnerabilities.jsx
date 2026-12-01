import { fmtDate } from '../lib/time'
import { useState, useEffect } from 'react'
import { vulnerabilities } from '../lib/supabase'
import { formatDistanceToNow } from 'date-fns'
import { SkeletonTable } from '../components/Skeleton'
import { EmptyVulnerabilities } from '../components/EmptyState'
import { SeverityBadge, SeverityBar, EPSSBadge } from '../components/SeverityBadge'
import { NewBadge } from '../components/NewIndicator'
import { VulnerabilityActorsPanel } from '../components/panels'
import CisaAdpAssessment from '../components/CisaAdpAssessment'
import CirclSightings from '../components/CirclSightings'
import VendorExploitStatements, {
  VendorExploitedNotInKev,
} from '../components/VendorExploitStatements'
import { useDemo } from '../contexts/DemoContext'
import useDemoData from '../hooks/useDemoData'
import { FoldWindow } from '../components/common'
import { glossaryUrl } from '../lib/plainTerms'
import ReliabilityLabel from '../components/badges/ReliabilityLabel'

export default function Vulnerabilities() {
  const { isDemoMode } = useDemo()
  const demoData = useDemoData()

  const [vulnList, setVulnList] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all') // all, critical, ransomware
  const [selectedVuln, setSelectedVuln] = useState(null)

  useEffect(() => {
    loadVulnerabilities()
    // loadVulnerabilities is redefined each render; listing it would reload on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, isDemoMode])

  async function loadVulnerabilities() {
    setLoading(true)

    // Demo mode: use mock vulnerabilities
    if (isDemoMode) {
      let data = [...demoData.vulnerabilities]

      if (filter === 'critical') {
        data = data.filter((v) => v.cvss_score >= 9.0)
      } else if (filter === 'ransomware') {
        data = data.filter((v) => v.metadata?.ransomware_campaign)
      } else if (filter === 'high_epss') {
        data = data.filter((v) => v.epss_score >= 0.1)
      }

      setVulnList(data)
      setLoading(false)
      return
    }

    try {
      let data, error

      if (filter === 'critical') {
        const result = await vulnerabilities.getCritical(9.0)
        data = result.data
        error = result.error
      } else {
        const result = await vulnerabilities.getKEV({ limit: 100 })
        data = result.data
        error = result.error

        if (filter === 'ransomware' && data) {
          data = data.filter((v) => v.ransomware_campaign_use)
        } else if (filter === 'high_epss' && data) {
          data = data.filter((v) => v.epss_score && v.epss_score >= 0.1)
        } else if (filter === 'has_exploit' && data) {
          data = data.filter((v) => v.has_public_exploit || v.exploit_count > 0)
        }
      }

      if (error) throw error
      setVulnList(data || [])
    } catch (error) {
      console.error('Error loading vulnerabilities:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1
          className="text-xl sm:text-2xl font-bold text-white"
          title="Known Exploited Vulnerabilities (CISA KEV)"
        >
          Vulnerabilities attackers are using
        </h1>
        <p className="text-gray-400 text-sm mt-1">
          Software flaws that CISA, the US cyber-defence agency, has seen attackers use: its{' '}
          <a
            href={glossaryUrl('kev')}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:underline"
          >
            <abbr title="Known Exploited Vulnerabilities">KEV</abbr>
          </a>{' '}
          catalog. Severity is the flaw&apos;s{' '}
          <a
            href={glossaryUrl('cvss')}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:underline"
          >
            <abbr title="Common Vulnerability Scoring System">CVSS</abbr>
          </a>{' '}
          score (0 to 10); chance of use is FIRST&apos;s{' '}
          <a
            href={glossaryUrl('epss')}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:underline"
          >
            <abbr title="Exploit Prediction Scoring System">EPSS</abbr>
          </a>{' '}
          estimate for the next 30 days.
        </p>
      </div>

      <VendorExploitedNotInKev demo={isDemoMode} />

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'All', hint: 'All KEVs' },
          { key: 'critical', label: 'Critical (9.0+)', hint: 'CVSS severity score 9.0 or more' },
          {
            key: 'high_epss',
            label: 'Likely to be used (10%+)',
            hint: 'High EPSS: 10% or more estimated chance of use in the next 30 days',
          },
          { key: 'has_exploit', label: 'Attack code public', hint: 'Has a public exploit' },
          { key: 'ransomware', label: 'Used by ransomware', hint: 'Known ransomware campaign use' },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            title={f.hint}
            className={`px-3 py-1.5 rounded text-sm ${
              filter === f.key
                ? 'bg-cyber-accent/20 text-cyber-accent border border-cyber-accent/50'
                : 'bg-gray-800 text-gray-400 border border-gray-700 hover:border-gray-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="cyber-card">
          <div className="text-2xl font-bold text-white">{vulnList.length}</div>
          <div className="text-sm text-gray-400" title="KEV entries in this list">
            In this list
          </div>
        </div>
        <div className="cyber-card">
          <div className="text-2xl font-bold text-red-400">
            {vulnList.filter((v) => v.cvss_score >= 9).length}
          </div>
          <div className="text-sm text-gray-400" title="CVSS 9.0 or more">
            Critical
          </div>
        </div>
        <div className="cyber-card">
          <div className="text-2xl font-bold text-purple-400">
            {vulnList.filter((v) => v.epss_score && v.epss_score >= 0.1).length}
          </div>
          <div className="text-sm text-gray-400" title="High EPSS: 10% or more">
            Likely to be used
          </div>
        </div>
        <div className="cyber-card">
          <div className="text-2xl font-bold text-green-400">
            {vulnList.filter((v) => v.has_public_exploit || v.exploit_count > 0).length}
          </div>
          <div className="text-sm text-gray-400" title="Has a public exploit">
            Attack code public
          </div>
        </div>
        <div className="cyber-card">
          <div className="text-2xl font-bold text-orange-400">
            {vulnList.filter((v) => v.ransomware_campaign_use).length}
          </div>
          <div className="text-sm text-gray-400" title="Known ransomware campaign use">
            Used by ransomware
          </div>
        </div>
        <div className="cyber-card">
          <div className="text-2xl font-bold text-yellow-400">
            {
              vulnList.filter((v) => {
                if (!v.kev_due_date) return false
                return new Date(v.kev_due_date) < new Date()
              }).length
            }
          </div>
          <div
            className="text-sm text-gray-400"
            title="Past CISA's due date for US federal agencies to fix"
          >
            Past fix-by date
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex gap-6">
        {/* Vuln List. min-w-0 keeps it inside the page; the card scrolls if the table is wider. */}
        <div className="flex-1 min-w-0">
          {loading ? (
            <SkeletonTable rows={8} cols={4} />
          ) : vulnList.length === 0 ? (
            <EmptyVulnerabilities />
          ) : (
            <FoldWindow className="cyber-card overflow-x-auto">
              <table className="cyber-table" data-tic-fold="">
                <thead>
                  <tr>
                    <th>CVE ID</th>
                    <th className="hidden md:table-cell">Vendor</th>
                    <th>
                      <abbr title="CVSS: severity score, 0 to 10">Severity</abbr>
                    </th>
                    <th className="hidden lg:table-cell">
                      <abbr title="EPSS: estimated chance of use in the next 30 days">
                        Chance of use
                      </abbr>
                    </th>
                    <th className="hidden md:table-cell" title="KEV added">
                      Added to catalog
                    </th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {vulnList.map((vuln) => (
                    <tr
                      key={vuln.cve_id}
                      onClick={() => setSelectedVuln(vuln)}
                      className="cursor-pointer"
                    >
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-cyber-accent">{vuln.cve_id}</span>
                          <NewBadge date={vuln.kev_date} thresholdHours={72} />
                        </div>
                        <div className="text-xs text-gray-500 truncate max-w-[10rem] xl:max-w-xs">
                          {vuln.description?.slice(0, 60)}...
                        </div>
                        <ReliabilityLabel kind="vulnerability" row={vuln} className="mt-1" />
                      </td>
                      <td className="hidden md:table-cell text-sm text-gray-400">
                        {vuln.affected_vendors?.[0] || 'Unknown'}
                      </td>
                      <td>
                        <div className="space-y-1">
                          <SeverityBadge score={vuln.cvss_score} />
                          <SeverityBar score={vuln.cvss_score} className="w-16" />
                        </div>
                      </td>
                      <td className="hidden lg:table-cell">
                        {vuln.epss_score ? (
                          <EPSSBadge score={vuln.epss_score} percentile={vuln.epss_percentile} />
                        ) : (
                          <span className="text-gray-600 text-xs">—</span>
                        )}
                      </td>
                      <td className="hidden md:table-cell text-sm text-gray-400">
                        {vuln.kev_date
                          ? formatDistanceToNow(new Date(vuln.kev_date), { addSuffix: true })
                          : 'Unknown'}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {(vuln.has_public_exploit || vuln.exploit_count > 0) && (
                            <span
                              className="px-1.5 py-0.5 text-xs rounded bg-green-900/50 text-green-400 border border-green-700/50"
                              title={`${vuln.exploit_count || 1} public exploit(s)`}
                            >
                              EXP{vuln.exploit_count > 1 ? ` (${vuln.exploit_count})` : ''}
                            </span>
                          )}
                          {vuln.ransomware_campaign_use && (
                            <span className="badge-critical" title="Used in ransomware campaigns">
                              RW
                            </span>
                          )}
                          {vuln.kev_due_date && new Date(vuln.kev_due_date) < new Date() && (
                            <span className="badge-high" title="Past CISA's fix-by date">
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </FoldWindow>
          )}
        </div>

        {/* Detail Panel */}
        {selectedVuln && (
          <div className="w-96 cyber-card hidden lg:block">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-mono text-cyber-accent">{selectedVuln.cve_id}</h3>
              <button
                onClick={() => setSelectedVuln(null)}
                className="text-gray-400 hover:text-white"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <ReliabilityLabel kind="vulnerability" row={selectedVuln} />
              <div>
                <div className="text-gray-500 mb-1">Description</div>
                <div className="text-gray-300 text-xs">{selectedVuln.description}</div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-gray-500 mb-1" title="CVSS score, 0 to 10">
                    Severity score
                  </div>
                  <SeverityBadge score={selectedVuln.cvss_score} showLabel />
                </div>
                {selectedVuln.epss_score && (
                  <div>
                    <div
                      className="text-gray-500 mb-1"
                      title="EPSS: estimated chance of use in the next 30 days"
                    >
                      Chance of use (EPSS)
                    </div>
                    <EPSSBadge
                      score={selectedVuln.epss_score}
                      percentile={selectedVuln.epss_percentile}
                    />
                  </div>
                )}
              </div>

              {selectedVuln.affected_vendors?.length > 0 && (
                <div>
                  <div className="text-gray-500 mb-1">Affected Vendors</div>
                  <div className="text-gray-300">{selectedVuln.affected_vendors.join(', ')}</div>
                </div>
              )}

              {selectedVuln.affected_products?.length > 0 && (
                <div>
                  <div className="text-gray-500 mb-1">Affected Products</div>
                  <div className="text-gray-300">{selectedVuln.affected_products.join(', ')}</div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-gray-500 mb-1" title="KEV added">
                    Added to catalog
                  </div>
                  <div className="text-gray-300">
                    {selectedVuln.kev_date
                      ? fmtDate(selectedVuln.kev_date, { year: true })
                      : 'Unknown'}
                  </div>
                </div>
                {selectedVuln.kev_due_date && (
                  <div>
                    <div
                      className="text-gray-500 mb-1"
                      title="CISA's due date for US federal agencies"
                    >
                      Fix-by date
                    </div>
                    <div
                      className={
                        new Date(selectedVuln.kev_due_date) < new Date()
                          ? 'text-red-400'
                          : 'text-gray-300'
                      }
                    >
                      {fmtDate(selectedVuln.kev_due_date, { year: true })}
                    </div>
                  </div>
                )}
              </div>

              <CisaAdpAssessment
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              <VendorExploitStatements
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              <CirclSightings
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              {selectedVuln.ransomware_campaign_use && (
                <div className="p-2 bg-red-900/20 border border-red-800/50 rounded">
                  <div className="text-red-400 text-xs font-medium">
                    Known Ransomware Campaign Use
                  </div>
                </div>
              )}

              {(selectedVuln.has_public_exploit || selectedVuln.exploit_count > 0) && (
                <div className="p-3 bg-green-900/20 border border-green-800/50 rounded space-y-2">
                  <div className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-green-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                      />
                    </svg>
                    <span className="text-green-400 text-xs font-medium">
                      {selectedVuln.exploit_count || 1} Public Exploit
                      {(selectedVuln.exploit_count || 1) > 1 ? 's' : ''} Available
                    </span>
                  </div>
                  {selectedVuln.exploit_types?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {selectedVuln.exploit_types.map((type) => (
                        <span
                          key={type}
                          className="px-1.5 py-0.5 text-xs rounded bg-green-900/50 text-green-300"
                        >
                          {type}
                        </span>
                      ))}
                    </div>
                  )}
                  {selectedVuln.exploit_platforms?.length > 0 && (
                    <div className="text-xs text-gray-400">
                      Platforms: {selectedVuln.exploit_platforms.join(', ')}
                    </div>
                  )}
                </div>
              )}

              {/* Threat Actors exploiting this CVE */}
              <VulnerabilityActorsPanel cveId={selectedVuln.cve_id} />

              <div className="pt-4 border-t border-gray-800 space-y-2">
                <a
                  href={`https://nvd.nist.gov/vuln/detail/${selectedVuln.cve_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-cyber-accent text-xs hover:underline"
                >
                  View on NVD →
                </a>
                <a
                  href={`https://www.cisa.gov/known-exploited-vulnerabilities-catalog`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-cyber-accent text-xs hover:underline"
                >
                  CISA KEV Catalog →
                </a>
                {(selectedVuln.has_public_exploit || selectedVuln.exploit_count > 0) && (
                  <a
                    href={`https://www.exploit-db.com/search?cve=${selectedVuln.cve_id?.replace('CVE-', '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-green-400 text-xs hover:underline"
                  >
                    Search Exploit-DB →
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Vulnerability Detail Modal */}
      {selectedVuln && (
        <div className="lg:hidden fixed inset-0 z-50 bg-cyber-darker/95 overflow-auto">
          <div className="min-h-screen p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-mono text-cyber-accent">{selectedVuln.cve_id}</h2>
              <button
                onClick={() => setSelectedVuln(null)}
                className="p-2 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white"
                aria-label="Close"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="cyber-card space-y-4 text-sm">
              <ReliabilityLabel kind="vulnerability" row={selectedVuln} />
              <div>
                <div className="text-gray-500 mb-1">Description</div>
                <div className="text-gray-300 text-xs">{selectedVuln.description}</div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-gray-500 mb-1" title="CVSS score, 0 to 10">
                    Severity score
                  </div>
                  <SeverityBadge score={selectedVuln.cvss_score} showLabel />
                </div>
                {selectedVuln.epss_score && (
                  <div>
                    <div
                      className="text-gray-500 mb-1"
                      title="EPSS: estimated chance of use in the next 30 days"
                    >
                      Chance of use (EPSS)
                    </div>
                    <EPSSBadge
                      score={selectedVuln.epss_score}
                      percentile={selectedVuln.epss_percentile}
                    />
                  </div>
                )}
              </div>

              {selectedVuln.affected_vendors?.length > 0 && (
                <div>
                  <div className="text-gray-500 mb-1">Affected Vendors</div>
                  <div className="text-gray-300">{selectedVuln.affected_vendors.join(', ')}</div>
                </div>
              )}

              {selectedVuln.affected_products?.length > 0 && (
                <div>
                  <div className="text-gray-500 mb-1">Affected Products</div>
                  <div className="text-gray-300">{selectedVuln.affected_products.join(', ')}</div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-gray-500 mb-1" title="KEV added">
                    Added to catalog
                  </div>
                  <div className="text-gray-300">
                    {selectedVuln.kev_date
                      ? fmtDate(selectedVuln.kev_date, { year: true })
                      : 'Unknown'}
                  </div>
                </div>
                {selectedVuln.kev_due_date && (
                  <div>
                    <div
                      className="text-gray-500 mb-1"
                      title="CISA's due date for US federal agencies"
                    >
                      Fix-by date
                    </div>
                    <div
                      className={
                        new Date(selectedVuln.kev_due_date) < new Date()
                          ? 'text-red-400'
                          : 'text-gray-300'
                      }
                    >
                      {fmtDate(selectedVuln.kev_due_date, { year: true })}
                    </div>
                  </div>
                )}
              </div>

              <CisaAdpAssessment
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              <VendorExploitStatements
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              <CirclSightings
                cveId={selectedVuln.cve_id}
                isKev={selectedVuln.is_kev === true}
                demo={isDemoMode}
              />

              {selectedVuln.ransomware_campaign_use && (
                <div className="p-2 bg-red-900/20 border border-red-800/50 rounded">
                  <div className="text-red-400 text-xs font-medium">
                    Known Ransomware Campaign Use
                  </div>
                </div>
              )}

              {(selectedVuln.has_public_exploit || selectedVuln.exploit_count > 0) && (
                <div className="p-3 bg-green-900/20 border border-green-800/50 rounded space-y-2">
                  <div className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-green-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                      />
                    </svg>
                    <span className="text-green-400 text-xs font-medium">
                      {selectedVuln.exploit_count || 1} Public Exploit
                      {(selectedVuln.exploit_count || 1) > 1 ? 's' : ''} Available
                    </span>
                  </div>
                  {selectedVuln.exploit_types?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {selectedVuln.exploit_types.map((type) => (
                        <span
                          key={type}
                          className="px-1.5 py-0.5 text-xs rounded bg-green-900/50 text-green-300"
                        >
                          {type}
                        </span>
                      ))}
                    </div>
                  )}
                  {selectedVuln.exploit_platforms?.length > 0 && (
                    <div className="text-xs text-gray-400">
                      Platforms: {selectedVuln.exploit_platforms.join(', ')}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-gray-800 space-y-2">
                <a
                  href={`https://nvd.nist.gov/vuln/detail/${selectedVuln.cve_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-cyber-accent text-sm hover:underline"
                >
                  View on NVD →
                </a>
                <a
                  href={`https://www.cisa.gov/known-exploited-vulnerabilities-catalog`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-cyber-accent text-sm hover:underline"
                >
                  CISA KEV Catalog →
                </a>
                {(selectedVuln.has_public_exploit || selectedVuln.exploit_count > 0) && (
                  <a
                    href={`https://www.exploit-db.com/search?cve=${selectedVuln.cve_id?.replace('CVE-', '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-green-400 text-sm hover:underline"
                  >
                    Search Exploit-DB →
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
