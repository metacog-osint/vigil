/**
 * Trends, open without an account.
 *
 * Claim counts come from RansomLook's claims only (publicClaims), over
 * complete days, read in pages so a window over 1,000 claims is counted in
 * full. A day is RansomLook's calendar day (Paris time), not a UTC day. Panels built on Ransomware.live's technique lists, and the sector
 * chart, which few claims carry, are on the signed-in page only.
 */
import { useEffect, useState } from 'react'
import { publicClaims, trendAnalysis } from '../../lib/supabase'
import {
  WeekComparisonCard,
  ChangeSummaryCard,
  ActivityTrendChart,
  ActorTrajectoryChart,
  ActorSelector,
} from '../../components'

const RANGES = [30, 60, 90]

export default function Trends() {
  const [days, setDays] = useState(30)
  const [week, setWeek] = useState(null)
  const [changes, setChanges] = useState(null)
  const [daily, setDaily] = useState([])
  const [loading, setLoading] = useState(true)
  const [dailyLoading, setDailyLoading] = useState(true)
  const [actorIds, setActorIds] = useState([])

  useEffect(() => {
    let live = true
    Promise.all([publicClaims.weekOverWeek(), trendAnalysis.getChangeSummary(7)])
      .then(([w, c]) => {
        if (!live) return
        setWeek(w)
        // Claims in the summary are the same RansomLook count as the week card.
        setChanges(c && { ...c, newIncidents: w.currentWeek.incidents_total })
      })
      .catch(() => {})
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    let live = true
    setDailyLoading(true)
    publicClaims
      .dailyCounts(days)
      .then((rows) => live && setDaily(rows || []))
      .finally(() => live && setDailyLoading(false))
    return () => {
      live = false
    }
  }, [days])

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Trends</h1>
          <p className="text-gray-300 text-sm mt-2 max-w-3xl">
            Leak-site claims RansomLook recorded, by the day RansomLook first saw them. Its days follow
            Paris time, so each one starts one or two hours before the UTC day. The week card compares
            the last 7 complete days with the 7 before them. A rise in claims is a rise in what groups
            posted, which is not the same as a rise in attacks.
          </p>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label="Chart period">
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={days === value}
              onClick={() => setDays(value)}
              className={`px-3 py-1.5 text-sm rounded min-h-[24px] ${
                days === value
                  ? 'bg-cyber-accent/20 text-cyber-accent'
                  : 'bg-gray-800 text-gray-400 hover:text-white'
              }`}
            >
              {value} days
            </button>
          ))}
        </div>
      </div>

      <h2 className="sr-only">The last 7 days</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <WeekComparisonCard data={week} loading={loading} />
        <ChangeSummaryCard data={changes} loading={loading} />
      </div>

      <div className="cyber-card p-6">
        <h2 className="text-sm text-gray-400 mb-4">Claims per day, last {days} complete days</h2>
        <ActivityTrendChart data={daily} loading={dailyLoading} />
      </div>

      <div className="cyber-card p-6">
        <h2 className="text-sm text-gray-400 mb-2">Groups compared</h2>
        <p className="text-xs text-gray-500 mb-4">
          Each group&apos;s claims in the 7 days to each date. Pick up to 5.
        </p>
        <div className="mb-4">
          <ActorSelector selectedIds={actorIds} onChange={setActorIds} maxSelections={5} />
        </div>
        <ActorTrajectoryChart actorIds={actorIds} days={days} height={280} />
      </div>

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
        (CC BY 4.0); KEV additions from CISA.
      </p>
    </div>
  )
}
