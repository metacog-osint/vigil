/**
 * Leak-site claims, open without an account.
 *
 * Only claims RansomLook reported, through publicClaims: Ransomware.live's
 * terms do not allow its rows to be served again, so there is no export and
 * nothing from it here. Signed in, /events shows the full activity view.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { publicClaims, publicHome } from '../../lib/supabase'
import { fmt } from '../../lib/time'
import { FoldWindow } from '../../components/common'
import { addDays, dayLabel, listJoin, todayUtc, windowCounts } from '../../components/site/format'

async function load() {
  const summary = await publicHome.summary()
  // The last complete day: the daily summary's, else yesterday (UTC)
  const day = summary?.day || addDays(todayUtc(), -1)
  const from = addDays(day, -6)
  const [list, rows] = await Promise.all([
    publicClaims.since(from),
    publicClaims.datesAndGroups({ from: addDays(day, -13), to: addDays(day, 1) }),
  ])
  if (!list) return { failed: true }
  const names = {}
  for (const c of list) if (c.actorId && c.actor) names[c.actorId] = c.actor
  const week = rows ? windowCounts(rows, from, day) : null
  const before = rows ? windowCounts(rows, addDays(day, -13), addDays(day, -7)) : null
  let groups = null
  if (week) {
    const missing = Object.keys(week.byGroup).filter((id) => !names[id])
    if (missing.length) Object.assign(names, await publicClaims.namesFor(missing))
    groups = Object.entries(week.byGroup)
      .filter(([id]) => names[id])
      .map(([id, n]) => ({
        id,
        name: names[id],
        week: n,
        before: before.byGroup[id] || 0,
        days: week.days[id].size,
      }))
      .sort((a, b) => b.week - a.week || a.name.localeCompare(b.name))
  }
  return { summary, day, from, list, week, before, groups }
}

export default function Claims() {
  const [state, setState] = useState(null)
  const [text, setText] = useState('')
  const [group, setGroup] = useState('')
  const [date, setDate] = useState('')

  useEffect(() => {
    let live = true
    load()
      .then((result) => live && setState(result))
      .catch(() => live && setState({ failed: true }))
    return () => {
      live = false
    }
  }, [])

  const { summary, day, from, list, week, before, groups } = state || {}
  const today = todayUtc()

  const shown = useMemo(() => {
    if (!list) return []
    const t = text.trim().toLowerCase()
    return list.filter(
      (c) =>
        (!t || (c.victim || '').toLowerCase().includes(t)) &&
        (!group || c.actorId === group) &&
        (!date || c.date === date)
    )
  }, [list, text, group, date])

  const groupOptions = useMemo(() => {
    const counts = {}
    for (const c of list || [])
      if (c.actorId && c.actor) counts[c.actorId] = (counts[c.actorId] || 0) + 1
    return Object.entries(counts)
      .map(([id, n]) => ({ id, n, name: (list || []).find((c) => c.actorId === id).actor }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  }, [list])

  const dates = useMemo(
    () => [...new Set((list || []).map((c) => c.date))].sort().reverse(),
    [list]
  )
  const todayCount = (list || []).filter((c) => c.date === today).length
  const topThree = (groups || []).slice(0, 3)

  return (
    <>
      <h1 className="page">Ransomware claims</h1>
      <p className="tic-reading" aria-live="polite">
        <span className="tic-reading-k">Today&apos;s reading</span>
        {state === null && 'Reading the latest claims.'}
        {state?.failed && 'The claims could not be read just now. Try again in a few minutes.'}
        {week && (
          <>
            In the 7 days to {dayLabel(day, true)}, leak sites showed{' '}
            <b>{week.total} victim claims</b> from {week.groups} groups, against {before.total} in
            the 7 days before.{' '}
            {topThree.length > 0 &&
              `${listJoin(topThree.map((g) => `${g.name} (${g.week})`))} posted the most. `}
            A claim is what a group says about a victim; none listed here has been verified.
          </>
        )}
      </p>

      {week && (
        <div className="tic-tiles">
          {day < today && (
            <div className="tile">
              <span className="k">First seen {dayLabel(today)} so far</span>
              <span className="v">{todayCount}</span>
            </div>
          )}
          <div className="tile">
            <span className="k">
              First seen {dayLabel(day)}
              {summary?.day === day && summary.groups != null
                ? `, from ${summary.groups} groups`
                : ''}
            </span>
            <span className="v">{(list || []).filter((c) => c.date === day).length}</span>
          </div>
          <div className="tile">
            <span className="k">
              7 days to {dayLabel(day)}; {before.total} in the 7 days before
            </span>
            <span className="v">{week.total}</span>
          </div>
          <div className="tile">
            <span className="k">
              Groups posting in those 7 days; {before.groups} in the 7 before
            </span>
            <span className="v">{week.groups}</span>
          </div>
        </div>
      )}

      {list && (
        <section className="blk" aria-labelledby="h-l">
          <div className="sh">
            <h2 className="sec" id="h-l">
              Claims since {dayLabel(from)}
            </h2>
            <span className="note" role="status">
              {shown.length === list.length
                ? `${list.length} claims`
                : `${shown.length} of ${list.length} claims`}
            </span>
          </div>
          <form className="filters" onSubmit={(e) => e.preventDefault()} role="search">
            <label>
              Find a victim
              <input
                type="search"
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <label>
              Group
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">All groups</option>
                {groupOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.n})
                  </option>
                ))}
              </select>
            </label>
            <label>
              First seen
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                <option value="">Any day</option>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {dayLabel(d)}
                  </option>
                ))}
              </select>
            </label>
          </form>
          {shown.length > 0 ? (
            <FoldWindow>
              <table className="ruled" data-tic-fold="10">
                <thead>
                  <tr>
                    <th>First seen</th>
                    <th>Claimed victim (unverified)</th>
                    <th>Group</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.id}>
                      <td className="nw">{dayLabel(c.date)}</td>
                      <td className="vic">{c.victim || 'Not named'}</td>
                      <td className="grp">
                        {c.actor ? <Link to={`/actors/${c.actorId}`}>{c.actor}</Link> : 'Not named'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </FoldWindow>
          ) : (
            <p className="note">No claim matches these filters.</p>
          )}
        </section>
      )}

      {groups && groups.length > 0 && (
        <section className="blk" aria-labelledby="h-g">
          <h2 className="sec" id="h-g">
            Groups behind these claims
          </h2>
          <p className="note">
            7 days to {dayLabel(day)}, the last complete day, beside the 7 days before.
          </p>
          <FoldWindow>
            <table className="ruled" data-tic-fold="10">
              <thead>
                <tr>
                  <th>Group</th>
                  <th className="n">7 days</th>
                  <th className="n">7 before</th>
                  <th className="n">Days posting</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <Link to={`/actors/${g.id}`}>{g.name}</Link>
                    </td>
                    <td className="n">{g.week}</td>
                    <td className="n">{g.before}</td>
                    <td className="n">{g.days} of 7</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </FoldWindow>
        </section>
      )}

      <section className="blk" aria-labelledby="h-m">
        <h2 className="sec" id="h-m">
          How to read this list
        </h2>
        <p>
          Names appear as the group posted them, so some are misspelled, truncated or a
          person&apos;s or product&apos;s name. A listing does not show that an attack happened,
          that data was taken, or that the named organization agrees. Claims come from{' '}
          <a href="https://www.ransomlook.io/">RansomLook</a> (CC BY 4.0), dated when it first saw
          them; web and onion addresses in names are defanged and never linked. Other leak-site
          trackers&apos; claims are not listed here: their terms do not allow it.
        </p>
        {summary?.dataAsOf && (
          <p className="note">Claims data as of {fmt(summary.dataAsOf, { year: true })}.</p>
        )}
      </section>
    </>
  )
}
