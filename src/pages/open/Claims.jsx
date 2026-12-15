/**
 * Leak-site claims, open without an account.
 *
 * Only claims RansomLook reported, through publicClaims: Ransomware.live's
 * terms do not allow its rows to be served again, so there is no export and
 * nothing from it here. Signed in, /events shows the full activity view.
 */
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { publicClaims, PUBLIC_CLAIMS_PAGE } from '../../lib/supabase'
import { FoldWindow } from '../../components/common'

export const PERIODS = [
  { days: 1, label: 'Today (UTC)' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 365, label: 'Last 365 days' },
]
// The group list covers the busiest window that stays a few reads long.
const GROUP_WINDOW_DAYS = 90

function periodFrom(params) {
  const days = Number(params.get('days'))
  return PERIODS.some((p) => p.days === days) ? days : 7
}

export default function Claims() {
  const [params, setParams] = useSearchParams()
  const days = periodFrom(params)
  const actorId = params.get('actor') || ''
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [groups, setGroups] = useState([])
  const [result, setResult] = useState({ rows: [], count: null, loading: true, failed: false })
  const [more, setMore] = useState(false)

  useEffect(() => {
    let live = true
    publicClaims.activeGroups(GROUP_WINDOW_DAYS).then((list) => live && setGroups(list))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    let live = true
    setResult((r) => ({ ...r, loading: true }))
    publicClaims.list({ search, actorId, days }).then(({ data, count, error }) => {
      if (!live) return
      setResult({ rows: data, count, loading: false, failed: Boolean(error) })
    })
    return () => {
      live = false
    }
  }, [search, actorId, days])

  function setFilter(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  async function loadMore() {
    setMore(true)
    const { data, error } = await publicClaims.list({
      search,
      actorId,
      days,
      offset: result.rows.length,
    })
    setMore(false)
    if (!error) setResult((r) => ({ ...r, rows: [...r.rows, ...data] }))
  }

  const { rows, count, loading, failed } = result
  const period = PERIODS.find((p) => p.days === days)
  const groupName = groups.find((g) => g.id === actorId)?.name

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-white">Claims</h1>
        <p className="text-gray-300 text-sm mt-2 max-w-3xl">
          Victims that ransomware and extortion groups name on their own leak sites, as RansomLook
          recorded them. A claim is the group&apos;s own statement, not a confirmed attack. Each
          name is the text the leak site posted; web and onion addresses in it are defanged.
        </p>
        <p className="text-gray-400 text-sm mt-1">
          Dates are the UTC day the claim was first seen. Sector and country show only where the
          source gave them.
        </p>
      </div>

      <form
        className="flex flex-col sm:flex-row flex-wrap gap-3"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(typed.trim())
        }}
      >
        <label className="flex-1 min-w-[12rem]">
          <span className="sr-only">Victim name contains</span>
          <input
            type="search"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value)
              if (!e.target.value) setSearch('')
            }}
            placeholder="Victim name contains…"
            className="cyber-input w-full"
          />
        </label>
        <label>
          <span className="sr-only">Group</span>
          <select
            value={actorId}
            onChange={(e) => setFilter('actor', e.target.value)}
            className="cyber-input w-full"
          >
            <option value="">All groups</option>
            {actorId && !groupName && <option value={actorId}>The group in the link</option>}
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.claims})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Period</span>
          <select
            value={days}
            onChange={(e) => setFilter('days', e.target.value === '7' ? '' : e.target.value)}
            className="cyber-input w-full"
          >
            {PERIODS.map((p) => (
              <option key={p.days} value={p.days}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="cyber-button-primary min-h-[24px]">
          Search
        </button>
      </form>
      <p className="text-xs text-gray-500">
        The group list holds groups with a claim in the last {GROUP_WINDOW_DAYS} days, with how
        many.
      </p>

      <p className="text-sm text-gray-300" aria-live="polite">
        {loading
          ? 'Loading claims…'
          : failed
            ? 'The claims could not be read just now. Try again in a minute.'
            : count === 0
              ? 'No claims match.'
              : `${rows.length.toLocaleString()} of ${(count ?? rows.length).toLocaleString()} claims, ${period.label.toLowerCase()}.`}
      </p>

      {rows.length > 0 && (
        <FoldWindow className="cyber-card overflow-x-auto">
          <table className="cyber-table" data-tic-fold="">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Victim (as posted)</th>
                <th scope="col">Group</th>
                <th scope="col" className="hidden md:table-cell">
                  Sector
                </th>
                <th scope="col" className="hidden md:table-cell">
                  Country
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((claim) => (
                <tr key={claim.id}>
                  <td className="whitespace-nowrap text-gray-400">{claim.date}</td>
                  <td className="text-white [overflow-wrap:anywhere]">{claim.victim}</td>
                  <td>
                    {claim.actor ? (
                      <Link to={`/actors/${claim.actorId}`} className="text-cyan-400 underline">
                        {claim.actor}
                      </Link>
                    ) : (
                      <span className="text-gray-500">Not named</span>
                    )}
                  </td>
                  <td className="hidden md:table-cell text-gray-400">{claim.sector || '—'}</td>
                  <td className="hidden md:table-cell text-gray-400">{claim.country || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </FoldWindow>
      )}

      {!loading && count !== null && rows.length < count && (
        <button
          type="button"
          onClick={loadMore}
          disabled={more}
          className="px-4 py-2 bg-gray-800 text-gray-200 rounded disabled:opacity-50"
        >
          {more ? 'Loading…' : `Show ${Math.min(PUBLIC_CLAIMS_PAGE, count - rows.length)} more`}
        </button>
      )}

      <p className="text-xs text-gray-500">
        Claims from{' '}
        <a
          href="https://www.ransomlook.io/"
          className="underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          RansomLook
        </a>{' '}
        (CC BY 4.0). Watchlists, alerts and exports need an account:{' '}
        <Link to="/auth?mode=login" className="underline">
          sign in
        </Link>
        .
      </p>
    </div>
  )
}
