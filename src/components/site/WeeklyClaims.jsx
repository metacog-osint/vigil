import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { publicClaims } from '../../lib/supabase'
import { axisTicks, chartStart, weeklyClaims } from '../../lib/weeklyClaims'
import { addDays, dayLabel, usualLabel } from './format'

const claimCount = (n) => `${n} ${n === 1 ? 'claim' : 'claims'}`
const period = (w) => `${dayLabel(w.from)} to ${dayLabel(w.to, true)}`

/** Claims per week as columns, with the usual week as a dashed line. Arrow keys move between the weeks. */
function Columns({ weeks, usual }) {
  const [active, setActive] = useState(null)
  const last = weeks.length - 1
  const most = weeks.reduce((best, w, i) => (w.count > weeks[best].count ? i : best), 0)
  const ticks = axisTicks(Math.max(usual, weeks[most].count))
  const top = ticks[ticks.length - 1]
  const at = (n) => `${(n / top) * 100}%`

  const onKeyDown = (e) => {
    const next = {
      ArrowLeft: Math.max(0, (active ?? last) - 1),
      ArrowRight: Math.min(last, (active ?? last) + 1),
      Home: 0,
      End: last,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setActive(next)
  }

  return (
    <div
      className="weeks"
      role="slider"
      tabIndex={0}
      aria-label="Claims per week. The arrow keys move between weeks."
      aria-valuemin={1}
      aria-valuemax={weeks.length}
      aria-valuenow={(active ?? last) + 1}
      aria-valuetext={`${claimCount(weeks[active ?? last].count)}, ${period(weeks[active ?? last])}`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive((i) => i ?? last)}
      onBlur={() => setActive(null)}
      onPointerLeave={() => setActive(null)}
    >
      <div className="plot">
        {ticks.map((t) => (
          <div key={t} className="grid-line" style={{ bottom: at(t) }}>
            <span>{t.toLocaleString('en-US')}</span>
          </div>
        ))}
        <div className="cols">
          {weeks.map((w, i) => (
            <div
              key={w.to}
              className={`col${active === i ? ' on' : ''}`}
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
            >
              <div className="bar" style={{ height: at(w.count) }}>
                {(i === last || i === most) && <span className="cap">{w.count}</span>}
              </div>
              {(last - i) % 4 === 0 && <span className="day">{dayLabel(w.to)}</span>}
            </div>
          ))}
        </div>
        <div className="usual" style={{ bottom: at(usual) }}>
          <span>Usual {usualLabel(usual)}</span>
        </div>
        {active !== null && (
          <div
            className="tip"
            style={
              active > last / 2
                ? { right: `${((last - active) / weeks.length) * 100}%` }
                : { left: `${(active / weeks.length) * 100}%` }
            }
          >
            <b>{claimCount(weeks[active].count)}</b>
            <span>{period(weeks[active])}</span>
            <span>Usual week: about {usualLabel(usual)}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/** The home page's chart: RansomLook's claims per week for 13 weeks to `day`, against the usual week. */
export default function WeeklyClaims({ day }) {
  const [data, setData] = useState(undefined)

  useEffect(() => {
    let live = true
    publicClaims
      .datesAndGroups({ from: chartStart(day), to: addDays(day, 1) })
      .then((rows) => live && setData(weeklyClaims(rows, day)))
      .catch(() => live && setData(null))
    return () => {
      live = false
    }
  }, [day])

  return (
    <section className="blk" aria-labelledby="h-w">
      <div className="sh">
        <h2 className="sec" id="h-w">
          Claims per week to {dayLabel(day, true)}
        </h2>
        <Link to="/trends">Daily claims</Link>
      </div>
      <p className="note">
        Each column counts the 7 days that end on its date, by the day RansomLook first saw each
        claim. The dashed line is the usual week, which is the average of the 8 weeks before the
        latest one.
        {chartStart(day) <= '2026-12-31' &&
          ' Claims rose in December 2026, and the cause is not known.'}
      </p>
      {data === undefined && <div className="weeks-wait">Reading the weekly claims.</div>}
      {data === null && (
        <p className="note">The weekly claims could not be read just now. Reload to try again.</p>
      )}
      {data && (
        <>
          <Columns weeks={data.weeks} usual={data.usual} />
          <details className="weeks-table">
            <summary>Show these figures as a table</summary>
            <table className="ruled">
              <thead>
                <tr>
                  <th>7 days</th>
                  <th className="n">Claims</th>
                </tr>
              </thead>
              <tbody>
                {[...data.weeks].reverse().map((w) => (
                  <tr key={w.to}>
                    <td>{period(w)}</td>
                    <td className="n">{w.count}</td>
                  </tr>
                ))}
                <tr>
                  <td>Usual week</td>
                  <td className="n">about {usualLabel(data.usual)}</td>
                </tr>
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}
