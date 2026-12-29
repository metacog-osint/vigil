/**
 * IOC Search Content - used within the unified IOCs page
 * Supports demo mode with mock data
 */
import { useState, useEffect, useCallback, useRef } from 'react'
import { iocs } from '../../lib/supabase'
import { formatDistanceToNow } from 'date-fns'
import {
  SkeletonList,
  EmptyIOCs,
  ExportButton,
  EnrichmentPanel,
  EnrichmentBadges,
  SanctionsResult,
} from '../../components'
import { useDemo } from '../../contexts/DemoContext'
import useDemoData from '../../hooks/useDemoData'
import { FoldWindow } from '../../components/common'
import ReliabilityLabel from '../../components/badges/ReliabilityLabel'
import { defang, defangOnion, isOnion } from '../../lib/defang'

const IOC_TYPES = [
  { key: '', label: 'All Types' },
  { key: 'hash_sha256', label: 'SHA256' },
  { key: 'hash_md5', label: 'MD5' },
  { key: 'ip', label: 'IP Address' },
  { key: 'domain', label: 'Domain' },
  { key: 'url', label: 'URL' },
]

/**
 * `publicView`: without an account there is no export, and the recent list is
 * the indicators seen most recently, a query anonymous requests can finish.
 */
export default function IOCSearchContent({ initialQuery = '', publicView = false }) {
  const { isDemoMode } = useDemo()
  const demoData = useDemoData()

  const [searchValue, setSearchValue] = useState(initialQuery)
  const [typeFilter, setTypeFilter] = useState('')
  const [countryFilter, setCountryFilter] = useState('')
  const [results, setResults] = useState([])
  const [recentIOCs, setRecentIOCs] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  async function handleSearch(e) {
    e?.preventDefault()
    // Either a value or a country is enough to search on.
    if (!searchValue.trim() && !countryFilter.trim()) return

    setLoading(true)
    setSearched(true)

    // Demo mode: search mock IOCs
    if (isDemoMode) {
      const searchLower = searchValue.trim().toLowerCase()
      let filtered = demoData.iocs.filter(
        (ioc) =>
          ioc.value.toLowerCase().includes(searchLower) ||
          ioc.actor_name?.toLowerCase().includes(searchLower)
      )
      if (typeFilter) {
        filtered = filtered.filter((ioc) => ioc.type === typeFilter)
      }
      // Demo mode used to drop countryFilter on the floor. Typing a country
      // returned every sample indicator, presented as though it had been
      // filtered - and with an empty search box it returned the whole set,
      // because ''.includes('') is true for everything. The field was on
      // screen making a claim the results did not honour.
      const country = countryFilter.trim().toUpperCase()
      if (country) {
        filtered = filtered.filter((ioc) => ioc.country_code === country)
      }
      setResults(filtered)
      setLoading(false)
      return
    }

    try {
      const { data, error } = await iocs.search(
        searchValue.trim(),
        typeFilter || null,
        countryFilter.trim() || null
      )
      if (error) throw error
      setResults(data || [])
    } catch (error) {
      console.error('Search error:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadRecentIOCs = useCallback(async () => {
    // Demo mode: use mock IOCs
    if (isDemoMode) {
      setRecentIOCs(demoData.iocs)
      return
    }

    try {
      const { data, error } = publicView ? await iocs.getRecentlySeen(50) : await iocs.getRecent(50)
      if (error) throw error
      setRecentIOCs(data || [])
    } catch (error) {
      console.error('Error loading recent IOCs:', error)
    }
  }, [isDemoMode, demoData.iocs, publicView])

  useEffect(() => {
    loadRecentIOCs()
  }, [loadRecentIOCs])

  // A value passed in from another page is searched once, on arrival.
  const initialSearch = useRef(handleSearch)
  useEffect(() => {
    if (initialQuery) initialSearch.current()
  }, [initialQuery])

  const getTypeBadge = (type) => {
    switch (type) {
      case 'hash_sha256':
      case 'hash_md5':
      case 'hash_sha1':
        return 'badge-info'
      case 'ip':
        return 'badge-high'
      case 'domain':
        return 'badge-medium'
      case 'url':
        return 'badge-low'
      default:
        return 'badge-info'
    }
  }

  const getConfidenceBadge = (confidence) => {
    switch (confidence) {
      case 'high':
        return 'badge-critical'
      case 'medium':
        return 'badge-medium'
      case 'low':
        return 'badge-low'
      default:
        return 'badge-info'
    }
  }

  const displayList = searched ? results : recentIOCs

  return (
    <div className="space-y-6">
      {/* Search Form */}
      <form onSubmit={handleSearch} className="cyber-card">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Enter hash, IP, domain, or URL..."
              aria-label="Search indicators by hash, IP, domain or URL"
              className="cyber-input w-full font-mono"
            />
          </div>
          <input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value.toUpperCase().slice(0, 2))}
            placeholder="Country"
            aria-label="Filter by the country the infrastructure is located in (ISO-2 code)"
            className="cyber-input w-24 font-mono uppercase"
            maxLength={2}
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by indicator type"
            className="cyber-input"
          >
            {IOC_TYPES.map((type) => (
              <option key={type.key} value={type.key}>
                {type.label}
              </option>
            ))}
          </select>
          <button type="submit" className="cyber-button-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        <div className="mt-3 text-xs text-gray-500">
          Examples: SHA256 hash, MD5 hash, IP address, domain name. A two-letter country code
          searches by where the infrastructure is hosted, with or without a value.
        </div>
      </form>

      {/* A searched wallet address is checked against the OFAC SDN list */}
      {searched && !isDemoMode && <SanctionsResult value={searchValue} />}

      {/* CC BY 4.0 requires the credit wherever the located data is shown */}
      {searched && (
        <p className="text-xs text-gray-600">
          Country shows where the address is hosted. IP geolocation by{' '}
          <a
            href="https://db-ip.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            DB-IP
          </a>
          , used under CC BY 4.0.
        </p>
      )}

      {/* Results */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">
            {searched
              ? `Search Results (${results.length})`
              : publicView
                ? `Recently Seen IOCs (${recentIOCs.length})`
                : `Recent IOCs (${recentIOCs.length})`}
          </h2>
          {!publicView && (
            <ExportButton
              data={displayList}
              entityType="iocs"
              filename={searched ? 'vigil-ioc-search-results' : 'vigil-recent-iocs'}
            />
          )}
        </div>

        {loading ? (
          <SkeletonList items={5} />
        ) : displayList.length === 0 ? (
          <EmptyIOCs />
        ) : (
          <FoldWindow>
            <div className="space-y-2" data-tic-fold="">
              {displayList.map((ioc) => (
                <div key={ioc.id} className="cyber-card">
                  <div className="flex flex-col md:flex-row md:items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className={getTypeBadge(ioc.type)}>
                        {ioc.type.replace('hash_', '').toUpperCase()}
                      </span>
                      <span
                        className={getConfidenceBadge(ioc.confidence)}
                        title="The feed's own confidence in this indicator"
                      >
                        {ioc.confidence}
                      </span>
                      <ReliabilityLabel kind="ioc" row={ioc} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-sm text-white break-all">
                        {defangOnion(ioc.value)}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                        {ioc.malware_family && (
                          <span className="text-orange-400">{ioc.malware_family}</span>
                        )}
                        {/* Groups reached through the reviewed family mapping, not a
                          direct actor column - no feed sets one. */}
                        {ioc.actor_names?.length > 0
                          ? ioc.actor_names.map((name) => (
                              <span key={name} className="text-cyber-accent">
                                {name}
                              </span>
                            ))
                          : ioc.threat_actor?.name && (
                              <span className="text-cyber-accent">{ioc.threat_actor.name}</span>
                            )}
                        {/* Where the infrastructure sits, for the indicators that
                          resolve to an address (migration 097) */}
                        {ioc.country_code && (
                          <span
                            className="font-mono text-gray-300"
                            title="Country the address is located in"
                          >
                            {ioc.country_code}
                          </span>
                        )}
                        {ioc.sanctioned_by && (
                          <span
                            className="text-red-400"
                            title={`OFAC designated: ${ioc.sanctioned_by}`}
                          >
                            OFAC: {ioc.sanctioned_by}
                          </span>
                        )}
                        {ioc.sighting_count > 1 && <span>seen {ioc.sighting_count}×</span>}
                        {ioc.tags?.length > 0 && <span>{ioc.tags.slice(0, 3).join(', ')}</span>}
                      </div>
                      <EnrichmentBadges metadata={ioc.metadata} ioc={ioc} />
                    </div>

                    <div className="text-right text-xs text-gray-500">
                      <div>
                        First:{' '}
                        {ioc.first_seen
                          ? formatDistanceToNow(new Date(ioc.first_seen), { addSuffix: true })
                          : 'Unknown'}
                      </div>
                      <div>
                        Last:{' '}
                        {ioc.last_seen
                          ? formatDistanceToNow(new Date(ioc.last_seen), { addSuffix: true })
                          : 'Unknown'}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 mt-3 pt-3 border-t border-gray-800">
                    {ioc.type.includes('hash') && (
                      <>
                        <a
                          href={`https://www.virustotal.com/gui/file/${ioc.value}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyber-accent hover:underline"
                        >
                          VirusTotal →
                        </a>
                        <a
                          href={`https://bazaar.abuse.ch/browse.php?search=${ioc.value}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyber-accent hover:underline"
                        >
                          MalwareBazaar →
                        </a>
                      </>
                    )}
                    {ioc.type === 'ip' && (
                      <>
                        <a
                          href={`https://www.abuseipdb.com/check/${ioc.value}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyber-accent hover:underline"
                        >
                          AbuseIPDB →
                        </a>
                        <a
                          href={`https://www.shodan.io/host/${ioc.value}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyber-accent hover:underline"
                        >
                          Shodan →
                        </a>
                      </>
                    )}
                    {ioc.type === 'domain' && (
                      <a
                        href={`https://www.virustotal.com/gui/domain/${ioc.value}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-cyber-accent hover:underline"
                      >
                        VirusTotal →
                      </a>
                    )}
                    {/* An onion address is text, never a link */}
                    {ioc.source_url && isOnion(ioc.source_url) && (
                      <span className="text-xs text-gray-400 ml-auto break-all">
                        Source: {ioc.source}, {defang(ioc.source_url)}
                      </span>
                    )}
                    {ioc.source_url && !isOnion(ioc.source_url) && (
                      <a
                        href={ioc.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-gray-400 hover:underline ml-auto"
                      >
                        Source: {ioc.source}
                      </a>
                    )}
                  </div>

                  <EnrichmentPanel ioc={ioc} />
                </div>
              ))}
            </div>
          </FoldWindow>
        )}
      </div>
    </div>
  )
}
