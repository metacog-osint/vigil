/**
 * The evaluation of the surge rule (migration 179), open without an account.
 *
 * Every count comes from research/surge-rule-evaluation/results.json, which scripts/eval-surge-rule.mjs
 * builds and checks. A test holds that file to the script's output.
 */
import { Link } from 'react-router-dom'
import results from '../../../research/surge-rule-evaluation/results.json'
import { dayLabel, listJoin } from '../../components/site/format'

const REPO = 'https://github.com/metacog-osint/vigil'
const file = (path) => `${REPO}/blob/main/${path}`
const commit = (sha) => `${REPO}/commit/${sha}`

const [backtest, first, second] = results.periods
const { whole, after, alternatives, example, live, headerOld, withLate } = results

const int = (n) => n.toLocaleString('en-US')
const two = (n) => n.toFixed(2)
const long = (iso, year) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
const range = (p) => `${dayLabel(p.from)} to ${dayLabel(p.to)}`

const ROWS = [
  ['Days tested', (p) => p.days],
  ['Claims a day', (p) => p.claimsPerDay.toFixed(1)],
  ['Old rule: flags a day', (p) => two(p.old.perDay)],
  ['Surge rule: flags a day', (p) => two(p.surge.perDay)],
  ['Surge rule: most flags on one day', (p) => p.surge.most],
  ['Surge rule: days with no flag', (p) => p.surge.daysWithNone],
  ['Surge rule: groups flagged', (p) => p.surge.groups],
  ['Surge rule: episodes', (p) => p.surge.episodes],
  ['Surge rule: flags in all', (p) => p.surge.flags],
  ['Of those, batches', (p) => p.surge.batch],
  ['Of those, no claims in the 8 weeks before', (p) => p.surge.noBaseline],
]

const RULES = [
  ['Old rule', 'old'],
  ['Surge rule', 'surge'],
  ['Surge rule with a Poisson distribution', 'poisson'],
  ['Surge rule with claims on at least 2 days', 'twoDays'],
]

const TICKS = ['2026-08-26', '2026-10-01', '2026-11-01', '2026-12-01']
const TOP = 40

/** Flags per day: the surge rule as columns, the old rule as a line, both on one scale. */
function FlagsPerDay() {
  const { daily } = results
  const n = daily.length
  const left = (iso) => `${(daily.findIndex(([day]) => day === iso) / n) * 100}%`
  const line = daily
    .map(([, old], i) => `${i === 0 ? 'M' : 'L'}${i} ${TOP - old}L${i + 1} ${TOP - old}`)
    .join('')
  return (
    <figure className="flags">
      <div className="keys" aria-hidden="true">
        <span className="key old">Old rule</span>
        <span className="key new">Surge rule</span>
      </div>
      <div className="plot">
        {[0, 10, 20, 30, 40].map((t) => (
          <div key={t} className="grid-line" style={{ bottom: `${(t / TOP) * 100}%` }}>
            <span>{t}</span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${n} ${TOP}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Flags per day from ${dayLabel(backtest.from)} to ${dayLabel(second.to, true)}. The old rule averages ${two(backtest.old.perDay)}, ${two(first.old.perDay)} and ${two(second.old.perDay)} in the three periods. The surge rule averages ${two(backtest.surge.perDay)}, ${two(first.surge.perDay)} and ${two(second.surge.perDay)}.`}
        >
          {daily.map(([day, , surge], i) =>
            surge ? (
              <rect key={day} className="col" x={i} y={TOP - surge} width="1" height={surge} />
            ) : null
          )}
          <path className="old-line" d={line} />
        </svg>
        {[first, second].map((p) => (
          <div key={p.id} className="split" style={{ left: left(p.from) }}>
            <span>{dayLabel(p.from)}</span>
          </div>
        ))}
        {TICKS.map((iso) => (
          <span key={iso} className="tick" style={{ left: left(iso) }}>
            {dayLabel(iso)}
          </span>
        ))}
      </div>
      <figcaption className="note">
        Each column is the number of groups the surge rule flagged that day. The line is the number
        the old rule would have flagged. The dashed lines mark the first day after the backtest and
        the start of the third period.
      </figcaption>
    </figure>
  )
}

function Section({ id, title, children }) {
  return (
    <section className="blk" aria-labelledby={id}>
      <h2 className="sec" id={id}>
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function SurgeEvaluation() {
  const flagged = example.days.filter((d) => d.day >= second.from)
  const peak = flagged.find((d) => d.day === '2026-12-28')
  return (
    <div className="eval">
      <h1 className="page">Evaluation of the surge rule</h1>
      <p>
        Vigil marks a ransomware group as unusual when its leak-site claims rise far above that
        group&apos;s own record. One group marked on one day is a flag. In the backtest used to
        choose it, this surge rule raised <b>{two(backtest.surge.perDay)} flags a day</b>, where the
        old rule raised {two(backtest.old.perDay)}. The rate stayed close to that for {first.days}{' '}
        days, at {two(first.surge.perDay)}, and then rose to <b>{two(second.surge.perDay)} a day</b>{' '}
        from {long(second.from)} to {long(second.to, true)}. More than half of all flags were weeks
        in which most claims came on one day. Nobody has checked the flagged weeks against
        independent evidence, so the accuracy of the rule is not known.
      </p>

      <Section id="e-question" title="Question">
        <p>
          How many groups does the surge rule flag on a day, and what kind of week does it flag? Did
          the rate measured when the rule was chosen hold in the weeks that followed?
        </p>
      </Section>

      <Section id="e-rule" title="Rule">
        <p>
          The surge rule looks at a group&apos;s claims in the last 7 complete days. It flags the
          group when there are at least 5 claims, on at least 3 different days, and the chance of
          that many claims is below 1%. The chance comes from a negative binomial distribution
          fitted to the group&apos;s own 8 weeks before, with an average of at least 1 claim a week.
          The rule is in{' '}
          <a href={file('supabase/migrations/179_actor_surge_rule.sql')}>migration 179</a>.
        </p>
        <p>
          The <a href={file('supabase/migrations/077_data_quality_and_trends.sql')}>old rule</a>{' '}
          flagged a group with at least 3 claims in 8 calendar days, when that was more than 1.25
          times the 7 days before.
        </p>
      </Section>

      <Section id="e-data" title="Data">
        <p>
          The claims come from <a href="https://www.ransomlook.io/">RansomLook</a> (CC BY 4.0),
          which reads the groups&apos; own leak sites. A claim is the group&apos;s statement and is
          not a confirmed attack. This page uses {int(results.claims)} claims from {results.groups}{' '}
          groups, dated {long(results.claimsFrom)} to {long(results.lastDay, true)}, as Vigil held
          them on {long(results.readOn, true)}. Claims before {long(backtest.from)} serve only as
          the baseline. A day is RansomLook&apos;s calendar day, which follows Paris time.
        </p>
        <p>
          Another {results.lateClaims} claims are left out, because Vigil stored them a week or more
          after their own date and the rule could not have counted them at the time. With them, the
          surge rule&apos;s rate in the last period would be {two(withLate.second.perDay)} a day,
          and its rates in the other two periods would not change.
        </p>
      </Section>

      <Section id="e-terms" title="Definitions">
        <dl>
          <dt>Flag</dt>
          <dd>
            One group that meets the rule on one day. A group that stays unusual for 4 days counts
            as 4 flags.
          </dd>
          <dt>Episode</dt>
          <dd>
            A run of days in a row on which the same group is flagged. A run that crosses from one
            period into the next counts in both.
          </dd>
          <dt>Batch</dt>
          <dd>
            A flag where more than half of the week&apos;s claims came on one day. A batch can be a
            backlog that the group posted at once.
          </dd>
          <dt>Hit</dt>
          <dd>
            A flagged week in which the group really did attack more victims. Vigil has no source
            that settles this, so this page gives no count of hits.
          </dd>
          <dt>False alarm</dt>
          <dd>
            A flagged week with another cause, such as a backlog, repeated posts or a change of
            name. This page gives no count of these either, for the same reason.
          </dd>
        </dl>
      </Section>

      <Section id="e-results" title="Results">
        <div
          className="scroll"
          role="region"
          aria-label="Flags before and after the rule was chosen"
          tabIndex={0}
        >
          <table className="ruled">
            <caption>Flags before and after the rule was chosen, 2026</caption>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col" className="n">
                  Backtest, {range(backtest)}
                </th>
                <th scope="col" className="n">
                  {range(first)}
                </th>
                <th scope="col" className="n">
                  {range(second)}
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {results.periods.map((p) => (
                    <td key={p.id} className="n">
                      {value(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <FlagsPerDay />
        <p>
          The script also reproduces the live site. On {long(live.day, true)} the site had flagged{' '}
          {listJoin(live.listed.map((g) => `${g.name} (${g.claims} claims)`))}, and the script flags
          the same two groups with the same counts.
        </p>

        <h3>Rules compared in the backtest</h3>
        <div
          className="scroll"
          role="region"
          aria-label="Rules compared in the backtest"
          tabIndex={0}
        >
          <table className="ruled">
            <caption>Four rules over the same {backtest.days} days</caption>
            <thead>
              <tr>
                <th scope="col">Rule</th>
                <th scope="col" className="n">
                  Flags a day
                </th>
                <th scope="col" className="n">
                  Most on one day
                </th>
                <th scope="col" className="n">
                  Days with none
                </th>
                <th scope="col" className="n">
                  Episodes
                </th>
                <th scope="col" className="n">
                  Groups
                </th>
              </tr>
            </thead>
            <tbody>
              {RULES.map(([label, id]) => (
                <tr key={id}>
                  <th scope="row">{label}</th>
                  <td className="n">{two(alternatives[id].perDay)}</td>
                  <td className="n">{alternatives[id].most}</td>
                  <td className="n">{alternatives[id].daysWithNone}</td>
                  <td className="n">{alternatives[id].episodes}</td>
                  <td className="n">{alternatives[id].groups}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          These counts match the table in the migration, except for the old rule, which the
          migration gives as 17.1 flags a day, {headerOld.episodes} episodes and {headerOld.groups}{' '}
          groups. The migration was written before {long(backtest.to)} had ended, and the script
          gives its three figures when that day&apos;s claims are left out. The migration also lists
          a version with a 12-week baseline. It is not rebuilt here, because it needs claims from
          before RansomLook became Vigil&apos;s source on 29 May 2026.
        </p>
      </Section>

      <Section id="e-failed" title="What failed">
        <ul>
          <li>
            <b>The low rate did not last.</b> From {long(second.from)} the surge rule raised{' '}
            {two(second.surge.perDay)} flags a day, more than three times its backtest rate, and no
            day passed without one. Claims rose as well, from {backtest.claimsPerDay} a day in the
            backtest to {second.claimsPerDay}. The cause has not been established. Two changes to
            how Vigil merges repeated posts also reached the code on {long(second.from)} (
            <a href={`${REPO}/pull/95`}>pull request 95</a> and{' '}
            <a href={`${REPO}/pull/103`}>pull request 103</a>), and they may have changed the
            counts.
          </li>
          <li>
            <b>Batches pass the rule.</b> Of the {whole.flags} flags since {long(backtest.from)},{' '}
            {whole.batch} were batches. Since {long(second.from)} it was {second.surge.batch} of{' '}
            {second.surge.flags}. The rule asks for claims on 3 different days, and one large batch
            with a few claims on two other days meets that test.
          </li>
          <li>
            <b>A pause followed by a batch looks like a surge.</b> {example.name} posted nothing
            from 13 to 21 December and then {peak.largest} claims on 22 December. The rule flagged
            the group from {long(flagged[0].day)} to {long(flagged[flagged.length - 1].day)}. On{' '}
            {long(peak.day)} it counted {peak.claims} claims, against a usual week of about{' '}
            {Math.round(peak.usualWeek)}. Spread over the two weeks to 27 December, the group&apos;s
            claims come to {(example.twoWeeks / 2).toFixed(1)} a week.
          </li>
          <li>
            <b>Some flags have no record to compare with.</b> In {whole.noBaseline} of the{' '}
            {whole.flags} flags the group had no claims in the 8 weeks before. The rule then assumes
            1 claim a week. Such a flag shows that a group is new or has come back, and says nothing
            about its usual pace.
          </li>
        </ul>
      </Section>

      <Section id="e-changed" title="What changed">
        <ul>
          <li>
            Since 29 December 2026 the site and the feed show how many of the week&apos;s claims
            came on the largest day, so a reader can see a batch (
            <a href={`${REPO}/pull/125`}>pull request 125</a>). This does not change which groups
            are flagged.
          </li>
          <li>The rule and its limits are the same as on 19 November 2026.</li>
        </ul>
      </Section>

      <Section id="e-limits" title="Limits">
        <ul>
          <li>
            Accuracy was not measured. The counts show that the surge rule flags fewer groups than
            the old rule. They do not show that its flags are better, or what it missed.
          </li>
          <li>
            The surge rule was chosen from the rules above on the same {backtest.days} days, so only
            the {first.days + second.days} days after them test it. Over those days it raised{' '}
            {two(after.perDay)} flags a day.
          </li>
          <li>
            The days after the backtest were divided at {long(second.from)} after the results were
            known. That is the date of the two code changes named above.
          </li>
          <li>
            Flags on neighbouring days share most of their claims. The {whole.flags} flags are{' '}
            {whole.episodes} episodes from {whole.groups} groups, which is a better measure of how
            much evidence there is.
          </li>
          <li>
            The rule tests every group every day, so chance alone will raise some flags. This page
            does not estimate how many.
          </li>
          <li>
            The site lists only groups whose status is active, and this page counts every group.
          </li>
        </ul>
      </Section>

      <Section id="e-order" title="Order of rule and result">
        <p>
          The rule and its backtest reached GitHub in the same commit (
          <a href={commit('d9710a3')}>d9710a3</a>, dated 18 November 2026, US Central time), and the
          migration says that the rule was chosen from the alternatives it lists. The public record
          therefore does not show a rule that was fixed before its backtest. No expected rate for
          the following weeks was published in advance. The definitions and the division into
          periods were written for this page, after the results were known.
        </p>
      </Section>

      <Section id="e-run" title="Reproduce the tables">
        <p>
          Run <code>node scripts/eval-surge-rule.mjs</code> in the <a href={REPO}>repository</a>. It
          needs Node.js and no other package. It reads the claims per group per day from{' '}
          <a href={file('research/surge-rule-evaluation/claims.json')}>claims.json</a>, which holds
          no victim names, prints both tables and compares them with{' '}
          <a href={file('research/surge-rule-evaluation/results.json')}>results.json</a>. The groups
          that are unusual today are on the <Link to="/">overview</Link>.
        </p>
      </Section>
    </div>
  )
}
