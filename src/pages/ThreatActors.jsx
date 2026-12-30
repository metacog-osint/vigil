/**
 * ThreatActors Page
 * Main page for viewing and analyzing threat actors
 * Refactored to use extracted components from ./actors/
 */
import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { watchlists, threatActors, countries } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useSignedIn } from '../hooks/useSignedIn'
import { publicActor } from '../lib/publicActor'
import { CountryFilter, CountryCoverageNote } from '../components/common'
import { Tooltip, FIELD_TOOLTIPS } from '../components/Tooltip'
import { SECTORS } from '../lib/constants'

// Extracted components and hooks
import {
  useActorData,
  useActorSort,
  useActorIncidents,
  useRelatedActors,
  useLargestDay,
  useSavedFilters,
} from './actors'
import ActorDetailPanel from './actors/ActorDetailPanel'
import ActorOverviewView from './actors/ActorOverviewView'
import ActorTableView from './actors/ActorTableView'

export default function ThreatActors() {
  const { user } = useAuth()
  const signedIn = useSignedIn()
  // Filter state
  const [search, setSearch] = useState('')
  const [sectorFilter, setSectorFilter] = useState('')
  const [trendFilter, setTrendFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [originCountryFilter, setOriginCountryFilter] = useState('')
  const [countryOptions, setCountryOptions] = useState([])
  const [countryCoverage, setCountryCoverage] = useState(null)
  const [countriesLoading, setCountriesLoading] = useState(true)

  // UI state
  const { actorKey } = useParams()
  const navigate = useNavigate()
  const [selectedActor, setSelectedActor] = useState(null)
  const [actorNotFound, setActorNotFound] = useState(false)
  const resolvedKey = useRef(null)
  const [viewMode, setViewMode] = useState('table')
  const [selectedRows, setSelectedRows] = useState(new Set())
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1)
  const tableRef = useRef(null)

  // Data hooks
  const filters = {
    search,
    sectorFilter,
    trendFilter,
    typeFilter,
    statusFilter,
    originCountryFilter,
  }
  const {
    actors,
    loading,
    loadingMore,
    totalCount,
    hasMore,
    loadMore,
    trendSummary,
    userOrgProfile,
    riskScores,
  } = useActorData(filters)

  const { sortedActors, sortConfig, setSortConfig } = useActorSort(actors, riskScores)
  const { timelineEvents } = useActorIncidents(selectedActor)
  const relatedActors = useRelatedActors(selectedActor)
  const largestDay = useLargestDay(selectedActor)
  const savedFiltersHook = useSavedFilters()

  // Where a group is assessed to operate from - not where it attacks. The two
  // are separate columns and separate filters, because a feed once conflated
  // them and had Vigil asserting that the Equation Group targets the US.
  useEffect(() => {
    let cancelled = false

    Promise.all([threatActors.getOriginCountries(), countries.getCoverage()]).then(
      ([countryResult, coverageResult]) => {
        if (cancelled) return
        setCountryOptions(countryResult?.data || [])
        setCountryCoverage(
          (coverageResult?.data || []).find(
            (row) => row.dataset === 'threat_actors' && row.geography === 'origin'
          ) || null
        )
        setCountriesLoading(false)
      }
    )

    return () => {
      cancelled = true
    }
  }, [])

  // The url selects the actor, not the click. A detail view nobody can link
  // to is the group profiles being built and then hidden.
  useEffect(() => {
    if (!actorKey) {
      setSelectedActor(null)
      setActorNotFound(false)
      resolvedKey.current = null
      return
    }

    // The loaded list first. In demo mode it is the only source there is —
    // going straight to the database meant no demo group could ever open —
    // and on the real site it saves a round trip.
    const known = actors.find(
      (a) => a.id === actorKey || a.name?.toLowerCase() === actorKey.toLowerCase()
    )
    if (known) {
      setSelectedActor(known)
      setActorNotFound(false)
      resolvedKey.current = actorKey
      return
    }

    // The list grows as more pages load, so this effect reruns; ask the
    // database once per key rather than once per page of results.
    if (resolvedKey.current === actorKey) return

    let cancelled = false
    threatActors.getByIdOrName(actorKey, { open: !signedIn }).then(({ data, error }) => {
      if (cancelled) return
      resolvedKey.current = actorKey
      setSelectedActor((signedIn ? data : publicActor(data)) || null)
      // An unknown name and a failed lookup are different answers, and only
      // one of them is the visitor's fault. Say which.
      setActorNotFound(!data && !error)
    })

    return () => {
      cancelled = true
    }
  }, [actorKey, actors, signedIn])

  const selectActor = useCallback(
    (actor) => navigate(actor ? `/actors/${actor.id}` : '/actors'),
    [navigate]
  )

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (viewMode === 'overview' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')
        return

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault()
          setFocusedRowIndex((i) => Math.min(i + 1, sortedActors.length - 1))
          break
        case 'ArrowUp':
          e.preventDefault()
          setFocusedRowIndex((i) => Math.max(i - 1, 0))
          break
        case 'Enter':
          if (focusedRowIndex >= 0 && sortedActors[focusedRowIndex]) {
            selectActor(sortedActors[focusedRowIndex])
          }
          break
        case 'Escape':
          selectActor(null)
          setFocusedRowIndex(-1)
          break
        case '/':
          e.preventDefault()
          document.querySelector('input[type="text"]')?.focus()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [viewMode, focusedRowIndex, sortedActors, selectActor])

  // Row click handler
  function handleRowClick(actor, event) {
    // Selecting several rows is for adding them to a watchlist.
    if (event.shiftKey && signedIn) {
      setSelectedRows((prev) => {
        const next = new Set(prev)
        if (next.has(actor.id)) {
          next.delete(actor.id)
        } else {
          next.add(actor.id)
        }
        return next
      })
    } else {
      selectActor(actor)
      setSelectedRows(new Set())
    }
  }

  // Bulk watchlist add
  async function addSelectedToWatchlist() {
    if (selectedRows.size === 0) return

    try {
      const userId = user?.id
      if (!userId) {
        alert('Sign in to add actors to a watchlist.')
        return
      }
      const { data: lists } = await watchlists.getAll(userId)
      const actorList = lists?.find((w) => w.entity_type === 'actor')

      if (!actorList) {
        alert('No watchlist found for threat actors. Create one first.')
        return
      }

      let added = 0
      for (const actorId of selectedRows) {
        const { error } = await watchlists.addItem(actorList.id, actorId, userId)
        if (!error) added += 1
      }

      alert(
        added === selectedRows.size
          ? `Added ${added} actors to ${actorList.name}`
          : `Added ${added} of ${selectedRows.size} actors to ${actorList.name}; the rest were already on it or could not be added.`
      )
      setSelectedRows(new Set())
    } catch (error) {
      console.error('Error adding to watchlist:', error)
    }
  }

  // Export to CSV
  function exportToCSV() {
    const headers = [
      'Name',
      'Type',
      'Trend',
      'Incidents 7d',
      'Incidents Prev 7d',
      'Last Seen',
      'Status',
      'Risk Score',
      'Aliases',
      'Target Sectors',
    ]
    const rows = sortedActors.map((actor) => [
      actor.name,
      actor.actor_type || 'unknown',
      actor.trend_status || 'STABLE',
      actor.incidents_7d || 0,
      actor.incidents_prev_7d || 0,
      actor.last_seen || '',
      actor.status || 'active',
      riskScores[actor.id] || 0,
      (actor.aliases || []).join('; '),
      (actor.target_sectors || []).join('; '),
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `threat-actors-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Clear all filters
  function clearFilters() {
    setTypeFilter('')
    setTrendFilter('')
    setStatusFilter('')
    setSectorFilter('')
    setOriginCountryFilter('')
    setSearch('')
    setSortConfig({ field: 'incidents_7d', direction: 'desc' })
  }

  const hasActiveFilters =
    typeFilter || trendFilter || statusFilter || sectorFilter || originCountryFilter || search

  return (
    <div className="space-y-6">
      {/* Header with actions */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Threat Actors</h1>
          <p className="text-gray-400 text-sm mt-1">
            {totalCount.toLocaleString()} actors total
            {hasActiveFilters && ` • ${sortedActors.length} shown`}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Bulk watchlist button */}
          {selectedRows.size > 0 && (
            <button
              onClick={addSelectedToWatchlist}
              className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-500 text-white text-sm rounded flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
              Add {selectedRows.size} to Watchlist
            </button>
          )}

          {/* Saved filters and export need an account */}
          {signedIn && (
            <>
              {/* Saved Filters dropdown */}
              <div className="relative">
                <button
                  onClick={() =>
                    savedFiltersHook.setSavedFiltersOpen(!savedFiltersHook.savedFiltersOpen)
                  }
                  className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                    />
                  </svg>
                  Saved Filters
                </button>
                {savedFiltersHook.savedFiltersOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => savedFiltersHook.setSavedFiltersOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-1 z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-xl py-2 min-w-[250px]">
                      <div className="px-3 pb-2 border-b border-gray-700">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={savedFiltersHook.saveFilterName}
                            onChange={(e) => savedFiltersHook.setSaveFilterName(e.target.value)}
                            placeholder="Filter name..."
                            className="flex-1 px-2 py-1 text-sm bg-gray-800 border border-gray-600 rounded text-gray-300"
                          />
                          <button
                            onClick={() =>
                              savedFiltersHook.saveCurrentFilter({
                                search,
                                sectorFilter,
                                trendFilter,
                                typeFilter,
                                statusFilter,
                                sortConfig,
                              })
                            }
                            disabled={!savedFiltersHook.saveFilterName.trim()}
                            className="px-2 py-1 text-sm bg-cyan-700 hover:bg-cyan-800 text-white rounded disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                      {savedFiltersHook.savedFiltersList.length === 0 ? (
                        <div className="px-3 py-2 text-sm text-gray-500">No saved filters</div>
                      ) : (
                        savedFiltersHook.savedFiltersList.map((filter) => (
                          <div
                            key={filter.id}
                            className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-800"
                          >
                            <button
                              onClick={() => {
                                const q = filter.query || {}
                                setSearch(q.search || '')
                                setSectorFilter(q.sectorFilter || '')
                                setTrendFilter(q.trendFilter || '')
                                setTypeFilter(q.typeFilter || '')
                                setStatusFilter(q.statusFilter || '')
                                if (q.sortConfig) setSortConfig(q.sortConfig)
                                savedFiltersHook.setSavedFiltersOpen(false)
                              }}
                              className="flex-1 text-left text-sm text-gray-300 hover:text-white"
                            >
                              {filter.name}
                            </button>
                            <button
                              onClick={() => savedFiltersHook.deleteSavedFilter(filter.id)}
                              className="text-gray-500 hover:text-red-400"
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Export button */}
              <button
                onClick={exportToCSV}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded flex items-center gap-1.5"
                title="Export to CSV"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                Export
              </button>
            </>
          )}

          {/* View mode toggle */}
          <div className="flex bg-gray-800 rounded overflow-hidden">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 text-sm flex items-center gap-1 ${viewMode === 'table' ? 'bg-cyan-700 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 10h16M4 14h16M4 18h16"
                />
              </svg>
              Table
            </button>
            <button
              onClick={() => setViewMode('overview')}
              className={`px-3 py-1.5 text-sm flex items-center gap-1 ${viewMode === 'overview' ? 'bg-cyan-700 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"
                />
              </svg>
              Overview
            </button>
          </div>
        </div>
      </div>

      {/* Keyboard shortcuts hint */}
      <div className="hidden md:flex text-xs text-gray-600 gap-4">
        <span>
          <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">↑↓</kbd> Navigate
        </span>
        <span>
          <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">Enter</kbd> View details
        </span>
        <span>
          <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">/</kbd> Search
        </span>
        {signedIn && (
          <span>
            <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">Shift+Click</kbd> Select
            multiple
          </span>
        )}
      </div>

      {/* Trend Summary Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Tooltip
          content={FIELD_TOOLTIPS.escalating_summary.content}
          source={FIELD_TOOLTIPS.escalating_summary.source}
          position="bottom"
        >
          <button
            onClick={() => setTrendFilter(trendFilter === 'ESCALATING' ? '' : 'ESCALATING')}
            className={`cyber-card text-center cursor-pointer transition-all w-full ${trendFilter === 'ESCALATING' ? 'ring-2 ring-red-500' : ''}`}
          >
            <div className="text-2xl font-bold text-red-400">{trendSummary.escalating}</div>
            <div className="text-sm text-gray-400">Busier than usual</div>
          </button>
        </Tooltip>
        <Tooltip
          content={FIELD_TOOLTIPS.stable_summary.content}
          source={FIELD_TOOLTIPS.stable_summary.source}
          position="bottom"
        >
          <button
            onClick={() => setTrendFilter(trendFilter === 'STABLE' ? '' : 'STABLE')}
            className={`cyber-card text-center cursor-pointer transition-all w-full ${trendFilter === 'STABLE' ? 'ring-2 ring-gray-500' : ''}`}
          >
            <div className="text-2xl font-bold text-gray-400">{trendSummary.stable}</div>
            <div className="text-sm text-gray-400">Stable</div>
          </button>
        </Tooltip>
        <Tooltip
          content={FIELD_TOOLTIPS.declining_summary.content}
          source={FIELD_TOOLTIPS.declining_summary.source}
          position="bottom"
        >
          <button
            onClick={() => setTrendFilter(trendFilter === 'DECLINING' ? '' : 'DECLINING')}
            className={`cyber-card text-center cursor-pointer transition-all w-full ${trendFilter === 'DECLINING' ? 'ring-2 ring-green-500' : ''}`}
          >
            <div className="text-2xl font-bold text-green-400">{trendSummary.declining}</div>
            <div className="text-sm text-gray-400">Fewer than last week</div>
          </button>
        </Tooltip>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <div className="flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actors by name..."
            className="cyber-input w-full"
          />
        </div>
        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className={`cyber-input ${sectorFilter ? 'ring-2 ring-cyan-500 border-cyan-500' : ''}`}
          aria-label="Filter by target sector"
          title="Filter by target sector"
        >
          <option value="">All Sectors</option>
          {SECTORS.map((sector) => (
            <option key={sector} value={sector}>
              {sector.charAt(0).toUpperCase() + sector.slice(1)}
            </option>
          ))}
        </select>
        <CountryFilter
          geography="origin"
          value={originCountryFilter}
          onChange={setOriginCountryFilter}
          options={countryOptions}
          countKey="actors"
          loading={countriesLoading}
        />
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="text-sm text-gray-400 hover:text-cyan-400 flex items-center gap-1.5 px-3 py-2 rounded border border-gray-700 hover:border-gray-600 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
            Clear all filters
          </button>
        )}
      </div>

      {/* Origin is an assessment, and a thin one. Said plainly rather than
          letting a filtered list imply the other 4,021 groups have no origin. */}
      <CountryCoverageNote coverage={countryCoverage} geography="origin" />

      {/* A url naming a group we do not hold is an answer, so give it. */}
      {actorNotFound && (
        <div className="cyber-card mb-4 text-sm">
          <span className="text-white">No threat actor matches “{actorKey}”.</span>
          <span className="text-gray-400 ml-2">It may be tracked here under a different name.</span>
        </div>
      )}

      {/* Content */}
      <div className="flex gap-6">
        {/* min-w-0 keeps the list inside the page; the table's card scrolls if it is wider */}
        <div className="flex-1 min-w-0" ref={tableRef}>
          {viewMode === 'overview' ? (
            <ActorOverviewView
              actors={actors}
              loading={loading}
              totalCount={totalCount}
              trendSummary={trendSummary}
              onSelectActor={selectActor}
              onSetTypeFilter={setTypeFilter}
              onSetSectorFilter={setSectorFilter}
              typeFilter={typeFilter}
              setViewMode={setViewMode}
            />
          ) : (
            <ActorTableView
              actors={sortedActors}
              loading={loading}
              loadingMore={loadingMore}
              hasMore={hasMore}
              loadMore={loadMore}
              totalCount={totalCount}
              sortConfig={sortConfig}
              setSortConfig={setSortConfig}
              typeFilter={typeFilter}
              setTypeFilter={setTypeFilter}
              trendFilter={trendFilter}
              setTrendFilter={setTrendFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              selectedRows={selectedRows}
              focusedRowIndex={focusedRowIndex}
              onRowClick={handleRowClick}
              userOrgProfile={userOrgProfile}
              riskScores={riskScores}
            />
          )}
        </div>

        {/*
          Beside either view. It used to live inside the table branch, so
          selecting a group from the overview set state that nothing rendered
          and the click looked like it had done nothing.
        */}
        {selectedActor && (
          <ActorDetailPanel
            actor={selectedActor}
            onClose={() => selectActor(null)}
            timelineEvents={timelineEvents}
            largestDay={largestDay}
            relatedActors={relatedActors}
            onSelectActor={selectActor}
            publicView={!signedIn}
          />
        )}
      </div>

      {/* The same panel; its own lg:hidden decides which of the two shows. */}
      {selectedActor && (
        <ActorDetailPanel
          actor={selectedActor}
          onClose={() => selectActor(null)}
          timelineEvents={timelineEvents}
          largestDay={largestDay}
          relatedActors={relatedActors}
          onSelectActor={selectActor}
          isMobile={true}
          publicView={!signedIn}
        />
      )}
    </div>
  )
}
