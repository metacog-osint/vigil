import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { publicClaims, publicHome } from '../../lib/supabase'
import { fmt } from '../../lib/time'
import { useDemo } from '../../contexts/DemoContext'
import { largestDay } from '../../lib/largestDay'
import { productLabel } from '../../lib/productLabel'
import {
  addDays,
  countWord,
  dayLabel,
  epssLabel,
  listJoin,
  windowCounts,
} from '../../components/site/format'

async function load() {
  const summary = await publicHome.summary()
  if (!summary?.day) return { failed: true }
  const day = summary.day
  const [rows, surge, kev, newest] = await Promise.all([
    // Through today: a group's window can end a day after the summary's until the next build
    publicClaims.datesAndGroups({ from: addDays(day, -13) }),
    publicHome.surgeGroups(),
    publicHome.kevSince(addDays(day, -6)),
    publicClaims.list({ days: 3, limit: 12 }),
  ])
  const week = rows ? windowCounts(rows, addDays(day, -6), day) : null
  const before = rows ? windowCounts(rows, addDays(day, -13), addDays(day, -7)) : null
  const unusual = surge?.map((g) => ({
    ...g,
    largest: largestDay(
      rows?.filter((r) => r.actor_id === g.id),
      g.windowEnd
    ),
  }))
  return {
    summary,
    day,
    week,
    before,
    surge: unusual ?? null,
    kev,
    newest: newest.error ? null : newest.data,
  }
}

/**
 * The overview: the latest complete day's claims, the groups posting more than their own usual, the
 * newest claims and CISA's newest exploited-vulnerability listings, each with what it does not show.
 */
export default function Home() {
  const [state, setState] = useState(null)
  const { enterDemoMode } = useDemo()

  useEffect(() => {
    let live = true
    load()
      .then((result) => live && setState(result))
      .catch(() => live && setState({ failed: true }))
    return () => {
      live = false
    }
  }, [])

  const loading = state === null
  const failed = state?.failed
  const { summary, day, week, before, surge, kev, newest } = state || {}
  const since = day ? addDays(day, -6) : null
  const top = summary?.top?.groups?.[0]?.name

  return (
    <>
      <h1 className="page">What ransomware groups claim, and what is being exploited</h1>
      <p className="tic-reading" aria-live="polite">
        <span className="tic-reading-k">Today&apos;s reading</span>
        {loading && 'Reading the latest figures.'}
        {failed &&
          'The latest figures could not be read just now. The sections below each try again on their own.'}
        {summary && (
          <>
            Leak sites showed <b>{summary.claims} new victim claims</b> on {dayLabel(day, true)},
            from {summary.groups} groups
            {top ? (
              <>
                ; {top} posted the most ({summary.top.claims}).
              </>
            ) : (
              '.'
            )}{' '}
            {surge && surge.length > 0 && (
              <>
                <b>
                  {countWord(surge.length)} {surge.length === 1 ? 'group is' : 'groups are'} unusual
                </b>{' '}
                against {surge.length === 1 ? 'its' : 'their'} own last 8 weeks:{' '}
                {listJoin(surge.map((g) => g.name))}.{' '}
              </>
            )}
            {surge && surge.length === 0 && 'No group is unusual against its own last 8 weeks. '}
            {kev && (
              <>
                CISA has listed <b>{kev.length} more exploited vulnerabilities</b> since{' '}
                {dayLabel(since)}.{' '}
              </>
            )}
            Claims are unverified.
          </>
        )}
      </p>

      {summary && (
        <div className="tic-tiles">
          <div className="tile">
            <span className="k">
              Claims first seen {dayLabel(day)}, from {summary.groups} groups
            </span>
            <span className="v">{summary.claims}</span>
          </div>
          {week && (
            <div className="tile">
              <span className="k">
                Claims, 7 days to {dayLabel(day)}; {before.total} in the 7 days before
              </span>
              <span className="v">{week.total}</span>
            </div>
          )}
          {surge && (
            <div className="tile">
              <span className="k">Groups posting more than their own usual</span>
              <span className="v">{surge.length}</span>
            </div>
          )}
          {kev && (
            <div className="tile">
              <span className="k">Added to CISA&apos;s exploited list since {dayLabel(since)}</span>
              <span className="v">{kev.length}</span>
            </div>
          )}
        </div>
      )}

      {surge && surge.length > 0 && (
        <section className="blk" aria-labelledby="h-u">
          <div className="sh">
            <h2 className="sec" id="h-u">
              Groups posting more than usual
            </h2>
            <Link to="/actors">All groups</Link>
          </div>
          <p className="note">
            Each group against its own 8 weeks before. Unusual is not a warning, and a claim is not
            a confirmed attack. The largest day shows whether most of the week&apos;s claims were
            posted at once: such a batch can be a backlog and not a week of new attacks.
          </p>
          <table className="ruled">
            <thead>
              <tr>
                <th>Group</th>
                <th className="n">Claims, 7 days</th>
                <th className="n">Usual week</th>
                <th className="n">Largest day</th>
                <th className="n wide">Days posting</th>
                <th className="wide">Unusual since</th>
              </tr>
            </thead>
            <tbody>
              {surge.map((g) => (
                <tr key={g.id}>
                  <td>
                    <Link to={`/actors/${g.id}`}>{g.name}</Link>
                  </td>
                  <td className="n">{g.claims7d}</td>
                  <td className="n">
                    {g.newGroup || g.usualWeek == null
                      ? 'New group'
                      : `about ${Math.round(g.usualWeek * 10) / 10}`}
                  </td>
                  <td className="n">
                    {g.largest
                      ? `${g.largest.count} of ${g.largest.total} on ${dayLabel(g.largest.date)}`
                      : 'Not available'}
                  </td>
                  <td className="n wide">{g.days7d} of 7</td>
                  <td className="wide nw">
                    {g.flaggedAt ? dayLabel(g.flaggedAt) : 'Not recorded'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <div className="two">
        <section className="blk" aria-labelledby="h-c">
          <div className="sh">
            <h2 className="sec" id="h-c">
              Newest claims
            </h2>
            <Link to="/events">All claims</Link>
          </div>
          <p className="note">
            Unverified: what each group says on its own leak site, dated when RansomLook first saw
            it.
          </p>
          {newest === null && !loading && (
            <p className="note">The newest claims could not be read just now.</p>
          )}
          {newest && (
            <table className="ruled">
              <thead>
                <tr>
                  <th>First seen</th>
                  <th>Claimed victim</th>
                  <th>Group</th>
                </tr>
              </thead>
              <tbody>
                {newest.map((c) => (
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
          )}
        </section>
        <section className="blk" aria-labelledby="h-k">
          <div className="sh">
            <h2 className="sec" id="h-k">
              Newly listed as exploited
            </h2>
            <Link to="/vulnerabilities">All vulnerabilities</Link>
          </div>
          <p className="note">
            CISA&apos;s Known Exploited Vulnerabilities list (KEV). EPSS is FIRST&apos;s estimate of
            the chance of exploitation in the next 30 days.
          </p>
          {kev && kev.length === 0 && (
            <p className="note">Nothing added since {dayLabel(since)}.</p>
          )}
          {kev && kev.length > 0 && (
            <table className="ruled">
              <thead>
                <tr>
                  <th>CVE</th>
                  <th className="prod">Product</th>
                  <th>Added</th>
                  <th className="n">EPSS</th>
                  <th className="wide">Ransomware use</th>
                </tr>
              </thead>
              <tbody>
                {kev.slice(0, 10).map((v) => (
                  <tr key={v.cve_id}>
                    <td className="cve">
                      <a href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cve_id)}`}>
                        {v.cve_id}
                      </a>
                      <span className="sub">{productLabel(v)}</span>
                    </td>
                    <td className="prod">{productLabel(v)}</td>
                    <td className="nw">{dayLabel(v.kev_date)}</td>
                    <td className="n nw">{epssLabel(v.epss_score)}</td>
                    <td className="wide nw">{v.ransomware_campaign_use ? 'Yes' : 'Not known'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="blk" aria-labelledby="h-m">
        <h2 className="sec" id="h-m">
          Method and limits
        </h2>
        <p>
          Claims are counted by the date RansomLook first saw them. The count is a lower bound:
          groups that do not post, and victims who pay early, never appear. A group is marked
          unusual when its last 7 days would be rare given its own previous 8 weeks. Leak-site
          addresses are never shown as links. <Link to="/coverage">What Vigil does not cover</Link>.
        </p>
        {summary?.dataAsOf && (
          <p className="note">Claims data as of {fmt(summary.dataAsOf, { year: true })}.</p>
        )}
        <p className="note">
          Everything above is open to everyone. Accounts add watchlists, alerts and exports, but new
          accounts are closed for now. You can{' '}
          <button type="button" className="tool-link" onClick={enterDemoMode}>
            explore a demo with sample data
          </button>
          .
        </p>
      </section>
    </>
  )
}
