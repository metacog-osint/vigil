// @vitest-environment node
/**
 * Vigil's feed contract v2 builder (api/_lib/doctrineFeed.js). The last test runs the doctrine
 * kit's own tradecraft linter (Python, standard library) over the output when Python is present.
 */
import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  buildFeed,
  computedAsOf,
  EPSS_ALERT,
  EPSS_CURRENT_DAYS,
  contractHealth,
  countFromRange,
  healthBlock,
  HEALTH_FEEDS,
  HEALTH_LANES,
  LATE_NOTICE_DAYS,
  SECTOR_MAP,
  STATE_AG,
  stallCaveat,
  subjectOf,
  windowStarts,
} from '../../../api/_lib/doctrineFeed.js'

const ROOT = resolve(__dirname, '../../..')
const NOW = new Date('2026-10-30T18:00:00Z')

// threat_actors' surge columns (migration 179) for a group whose claims are unusual for it.
const SURGE = {
  surge_claims_7d: 14,
  surge_days_7d: 4,
  surge_baseline_mean: 3.25,
  surge_p: 0.0004,
  surge_new_group: false,
  surge_window_end: '2026-10-29',
}

const rows = () => ({
  actors: [{ id: 'a-akira', name: 'Akira', ...SURGE }],
  actorNames: { 'a-akira': 'Akira', 'a-qilin': 'Qilin' },
  claims: [
    {
      incident_id: 'i1',
      actor_id: 'a-akira',
      victim_name: 'Example Dental Group',
      discovered_date: '2026-10-30',
      victim_country: 'us',
      victim_sector: 'healthcare',
    },
    {
      incident_id: 'i2',
      actor_id: 'a-qilin',
      victim_name: 'Beispiel GmbH',
      discovered_date: '2026-10-29',
      victim_country: null,
      victim_sector: null,
    },
    {
      incident_id: 'i3',
      actor_id: 'a-gone',
      victim_name: null,
      discovered_date: '2026-10-29',
      victim_country: 'DE',
      victim_country_withheld: true,
    },
  ],
  kev: [
    {
      cve_id: 'CVE-2026-0001',
      kev_date: '2026-10-28',
      epss_score: 0.71,
      epss_date: '2026-10-30',
      ransomware_use: true,
      vendor: 'Acme',
      product: 'Gateway',
    },
    {
      cve_id: 'CVE-2026-0002',
      kev_date: '2026-10-27',
      epss_score: 0.9,
      epss_date: '2026-10-20',
      ransomware_use: true,
      description: 'Foo Server contains a path traversal',
    },
    {
      cve_id: 'CVE-2026-0003',
      kev_date: '2026-10-26',
      epss_score: null,
      ransomware_use: false,
      description: 'Bar contains a flaw',
    },
  ],
  // CISA's ADP ratings of exploitation active (176), joined to Vigil's copy of KEV.
  adp: [
    {
      cve_id: 'CVE-2026-0001',
      assessed_at: '2026-10-29T14:02:11.123+00:00',
      automatable: 'yes',
      technical_impact: 'total',
      in_kev: true,
      kev_date: '2026-10-28',
      vendor: 'Acme',
      product: 'Gateway',
    },
    {
      cve_id: 'CVE-2026-0009',
      assessed_at: '2026-10-27T09:00:00+00:00',
      automatable: 'no',
      technical_impact: 'partial',
      in_kev: false,
      kev_date: null,
      vendor: null,
      product: null,
      description: null,
    },
  ],
  ics: [
    {
      advisory_id: 'ICSA-26-301-01',
      title: 'Acme Controller',
      published_date: '2026-10-28',
      source_url: 'https://www.cisa.gov/news-events/ics-advisories/icsa-26-301-01',
      cvss_score: 8.1,
      cve_ids: ['CVE-2026-0100', 'CVE-2026-0101'],
    },
  ],
  disclosures: [
    {
      id: 'd1',
      company_name: 'Example Corp',
      source: 'ca-ag',
      filed_date: '2026-10-28',
      first_seen: '2026-10-29T10:00:00Z',
      persons_affected: 12345,
      persons_affected_scope: 'state_residents',
      filing_url: 'https://oag.ca.gov/x',
      match_status: 'unreviewed',
    },
    {
      id: 'd2',
      company_name: 'Listed Inc',
      source: 'sec-edgar',
      filed_date: null,
      first_seen: '2026-10-29T12:00:00Z',
      persons_affected: null,
    },
  ],
  // The database's counts behind each list; here the rows are all of them.
  counts: { actors: 1, claims: 3, kev: 3, adp: 2, ics: 1, disclosures: 2 },
})

const byId = (fc) => Object.fromEntries(fc.features.map((f) => [f.properties.id, f]))
const summaryTitle = (fc) => fc.features[0].properties.title

/**
 * feed_health rows (migration 163) at NOW, shaped like the 11-13 November 2026 stall: ransomlook
 * runs and succeeds, and has added nothing since 22:15 the day before.
 */
const healthRows = () => [
  {
    feed_id: 'ransomlook',
    state: 'fresh',
    last_status: 'success',
    last_success_at: '2026-10-30T17:45:39.53+00:00',
    last_attempt_at: '2026-10-30T17:45:39.53+00:00',
    stall_after_minutes: 1080,
    last_new_at: '2026-10-29T22:15:39.208+00:00',
    stalled: true,
  },
  {
    feed_id: 'data-quality',
    state: 'fresh',
    last_status: 'success',
    last_success_at: '2026-10-30T17:50:00+00:00',
    last_attempt_at: '2026-10-30T17:50:00+00:00',
    stall_after_minutes: null,
    last_new_at: null,
    stalled: null,
  },
  {
    feed_id: 'cisa-kev',
    state: 'fresh',
    last_status: 'success',
    last_success_at: '2026-10-30T16:00:00+00:00',
    last_attempt_at: '2026-10-30T16:00:00+00:00',
    stall_after_minutes: null,
    last_new_at: '2026-10-28T16:00:00+00:00',
    stalled: null,
  },
  {
    // An error after the last success: the source was not read on the latest attempt.
    feed_id: 'sec-edgar',
    state: 'fresh',
    last_status: 'error',
    last_success_at: '2026-10-30T10:00:00+00:00',
    last_attempt_at: '2026-10-30T16:00:00+00:00',
    stall_after_minutes: null,
    last_new_at: null,
    stalled: null,
  },
  {
    feed_id: 'state-breach-notices',
    state: 'late',
    last_status: 'success',
    last_success_at: '2026-10-29T17:47:03.794+00:00',
    last_attempt_at: '2026-10-29T17:47:03.794+00:00',
    stall_after_minutes: null,
    last_new_at: '2026-10-29T17:47:03.794+00:00',
    stalled: null,
  },
]

// The doctrine kit's rule for a lane read (tic_doctrine.history.lanes_ok), which COP's ledger applies.
const laneRead = (v) =>
  Boolean(v.last_ok) &&
  v.last_ok === v.checked_at &&
  (v.state == null || ['fresh', 'late', 'up'].includes(v.state))

describe('doctrineFeed', () => {
  it('builds a contract v2 FeatureCollection with a summary first', () => {
    const fc = buildFeed(rows(), NOW)
    expect(fc).toMatchObject({
      type: 'FeatureCollection',
      contract: 'tic-feed/2',
      program: 'vigil',
      generated_at: '2026-10-30T18:00:00Z',
    })
    const head = fc.features[0].properties
    expect(head.id).toBe('vigil:2026-10-30:summary')
    // Each window is named by the first date it includes, which is the date queried from.
    expect(head.title).toBe(
      'Vigil, 30 Oct 2026: 1 group with unusual claims; ' +
        '3 leak-site claims since 28 Oct (1 placed on the map); ' +
        '3 KEV additions since 23 Oct (1 meets the EPSS alert); ' +
        "2 CVEs CISA's ADP assessed as exploitation active since 23 Oct (1 not in Vigil's copy of KEV); " +
        '1 CISA ICS advisory published since 23 Oct; ' +
        '2 breach notices filed since 23 Oct'
    )
    expect(fc.features).toHaveLength(1 + 1 + 3 + 3 + 2 + 1 + 2)
  })

  it('dates each window from the same start the queries use, with the year when it differs', () => {
    expect(windowStarts(NOW)).toEqual({
      claims: '2026-10-28',
      kev: '2026-10-23',
      adp: '2026-10-23',
      ics: '2026-10-23',
      disclosures: '2026-10-23',
      disclosuresLate: '2026-08-24',
    })
    const newYear = new Date('2027-01-01T05:00:00Z')
    expect(windowStarts(newYear).claims).toBe('2026-12-30')
    const title = summaryTitle(buildFeed(rows(), newYear))
    expect(title).toMatch(/^Vigil, 1 Jan 2027: /)
    expect(title).toContain('leak-site claims since 30 Dec 2026')
    expect(title).toContain('KEV additions since 25 Dec 2026')
    // September is "Sep", not ICU's "Sept".
    expect(summaryTitle(buildFeed(rows(), new Date('2026-09-04T12:00:00Z')))).toMatch(
      /^Vigil, 4 Sep 2026: .* since 2 Sep \(/
    )
  })

  it("states the database's count when there are more than the rows returned", () => {
    // A busy stretch: the row queries stop at their caps, the counts do not. Surge
    // groups also outnumber the rows when a group's name only a restricted source supplied.
    const fc = buildFeed(
      { ...rows(), counts: { actors: 3, claims: 4500, kev: 120, disclosures: 2 } },
      NOW
    )
    const title = summaryTitle(fc)
    expect(title).toContain('3 groups with unusual claims (1 named in this feed)')
    expect(title).toContain('4,500 leak-site claims since 28 Oct (the latest 3 in this feed)')
    expect(title).toContain('120 KEV additions since 23 Oct (the latest 3 in this feed)')
    expect(title).toContain('2 breach notices filed since 23 Oct')
    // A tally of a capped page is not a count, so no sub-figure is drawn from one.
    expect(title).not.toContain('placed on the map')
    expect(title).not.toContain('EPSS alert')
    expect(title).not.toMatch(/\b3 leak-site claims/)
    // The items themselves are unchanged.
    expect(fc.features).toHaveLength(1 + 1 + 3 + 3 + 2 + 1 + 2)
  })

  it('states no figure for a count that failed, and never reads it as zero', () => {
    const counted =
      /\d+ (groups? with unusual claims|leak-site claim|KEV addition|CISA ICS advisor|breach notice)/
    const fc = buildFeed(
      {
        ...rows(),
        counts: { actors: null, claims: null, kev: Number.NaN, disclosures: undefined },
      },
      NOW
    )
    const title = summaryTitle(fc)
    expect(title).toContain('count unavailable for groups with unusual claims')
    expect(title).toContain('count unavailable for leak-site claims since 28 Oct')
    expect(title).toContain('count unavailable for KEV additions since 23 Oct')
    expect(title).toContain('count unavailable for breach notices filed since 23 Oct')
    expect(title).toContain('count unavailable for CISA ICS advisories published since 23 Oct')
    expect(title).not.toMatch(counted)
    expect(title).not.toContain('placed on the map')
    expect(fc.features).toHaveLength(1 + 1 + 3 + 3 + 2 + 1 + 2)

    // No counts at all is the same as failed counts, not a fallback to the rows.
    const bare = rows()
    delete bare.counts
    expect(summaryTitle(buildFeed(bare, NOW))).not.toMatch(counted)
    // Only a whole, non-negative number is a count.
    const junk = buildFeed(
      { ...rows(), counts: { actors: '1', claims: '3', kev: -1, disclosures: 2.5 } },
      NOW
    )
    expect(summaryTitle(junk)).not.toMatch(counted)
  })

  it('reads the total from a PostgREST Content-Range header', () => {
    expect(countFromRange('0-299/450')).toBe(450)
    expect(countFromRange('0-86/87')).toBe(87)
    expect(countFromRange('*/0')).toBe(0)
    expect(countFromRange('0-86/*')).toBeNull()
    expect(countFromRange('')).toBeNull()
    expect(countFromRange(null)).toBeNull()
  })

  it('publishes claims as claims, placed only when the country is not withheld', () => {
    const f = byId(buildFeed(rows(), NOW))
    const i1 = f['vigil:claim:i1']
    expect(i1.properties).toMatchObject({
      status_class: 'claimed',
      us_person_data: 'organizations',
      countries: ['US'],
      precision_class: 'country',
      sector: ['healthcare_and_public_health'],
      actors: [
        {
          name: 'Akira',
          role: 'responsible',
          actor_type: 'criminal_group',
          status_class: 'claimed',
          source_ids: ['ransomlook'],
        },
        {
          name: 'Example Dental Group',
          role: 'affected',
          actor_type: 'company',
          status_class: 'claimed',
          country: 'US',
        },
      ],
    })
    expect(i1.geometry.type).toBe('Point')
    expect(i1.properties.title).toBe('Akira claims Example Dental Group (healthcare, US)')
    const i3 = f['vigil:claim:i3']
    expect(i3.geometry).toBeNull()
    expect(i3.properties).toMatchObject({
      countries: [],
      us_person_data: 'none',
      title: 'An unnamed group claims an unnamed victim',
    })
    expect(i3.properties.visual.url).toMatch(/\/incidents$/)
  })

  it("states a surge against the group's own 8 weeks, and says when there is no baseline", () => {
    const input = rows()
    input.actors = [
      { id: 'a-akira', name: 'Akira', ...SURGE },
      {
        id: 'a-qilin',
        name: 'Qilin',
        ...SURGE,
        surge_claims_7d: 25,
        surge_days_7d: 5,
        surge_baseline_mean: 0,
        surge_p: 0,
        surge_new_group: true,
      },
    ]
    const f = byId(buildFeed(input, NOW))
    const akira = f['vigil:2026-10-30:actor:a-akira'].properties
    expect(akira.title).toBe(
      'Akira claimed 14 victims on 4 days in the 7 days to 29 Oct 2026, unusual for the group: about 3.3 a week in the 8 weeks before'
    )
    expect(akira).toMatchObject({
      tier: 'anomaly',
      indicator_id: 'VG-IND-1',
      warning_problem_id: 'VG-WP-1',
      direction: 'neutral',
      status_class: 'claimed',
    })
    expect(akira.title).not.toMatch(/escalat|1\.25x/)
    expect(akira.baseline_ref).toEqual({
      id: 'vigil-actor-8wk',
      window:
        "the group's own 8 weeks before the last 7 complete days, by RansomLook's calendar day (Paris time)",
      type: 'rolling',
      version: '179',
    })
    expect(akira.measures).toMatchObject({
      victims_7d: 14,
      posting_days_7d: 4,
      window_end: '2026-10-29',
      baseline_mean_per_week: 3.25,
      baseline_weeks: 8,
      p_value: 0.0004,
      new_group: false,
    })
    expect(akira.measures).not.toHaveProperty('largest_day')
    input.actors[0].largest_day = { date: '2026-10-24', count: 9, total: 14 }
    const batch = byId(buildFeed(input, NOW))['vigil:2026-10-30:actor:a-akira'].properties
    expect(batch.title).toBe(`${akira.title}; 9 of 14 claims arrived on 24 Oct 2026`)
    expect(batch.measures).toMatchObject({
      largest_day: '2026-10-24',
      largest_day_claims: 9,
      largest_day_of: 14,
      batch: true,
    })
    const qilin = f['vigil:2026-10-30:actor:a-qilin'].properties
    expect(qilin.title).toBe(
      'Qilin claimed 25 victims on 5 days in the 7 days to 29 Oct 2026, with none in the 8 weeks before'
    )
    expect(qilin.measures.new_group).toBe(true)
  })

  it("reads the surge flag (179), not 077's trend status", () => {
    const src = readFileSync(resolve(ROOT, 'api/feed.js'), 'utf8')
    expect(src).toContain('surge=is.true&status=eq.active&order=surge_claims_7d.desc')
    expect(src).not.toContain('trend_status=eq.ESCALATING')
  })

  it('puts an attributed origin on the actor, cited to its own source, and places the item by victims', () => {
    const input = rows()
    input.actors = [
      {
        id: 'a-akira',
        name: 'Akira',
        ...SURGE,
        origin_country: 'RU',
        origin_source: 'misp-galaxy',
      },
    ]
    const actor = byId(buildFeed(input, NOW))['vigil:2026-10-30:actor:a-akira']
    expect(actor.properties.countries).toEqual(['US'])
    expect(actor.geometry).toBeNull()
    expect(actor.properties.precision_class).toBe('none')
    expect(actor.properties.actors).toEqual([
      {
        name: 'Akira',
        role: 'responsible',
        actor_type: 'criminal_group',
        status_class: 'claimed',
        source_ids: ['ransomlook', 'misp-galaxy'],
        country: 'RU',
      },
    ])
    expect(actor.properties.measures).toMatchObject({
      origin_country: 'RU',
      origin_source: 'misp-galaxy',
    })
    expect(actor.properties.sources.map((s) => s.id)).toContain('misp-galaxy')
  })

  it('cites MITRE ATT&CK for an origin from ATT&CK, and leaves out an origin it cannot cite', () => {
    const input = rows()
    input.actors = [
      {
        id: 'a-akira',
        name: 'Akira',
        ...SURGE,
        origin_country: 'ru',
        origin_source: 'mitre-attack',
      },
      {
        id: 'a-other',
        name: 'Other',
        ...SURGE,
        surge_claims_7d: 9,
        origin_country: 'CN',
        origin_source: 'etda',
      },
    ]
    const f = byId(buildFeed(input, NOW))
    const akira = f['vigil:2026-10-30:actor:a-akira'].properties
    expect(akira.actors[0]).toMatchObject({
      country: 'RU',
      source_ids: ['ransomlook', 'mitre-attack'],
    })
    expect(akira.sources.map((s) => s.id)).toEqual(['vigil', 'ransomlook', 'mitre-attack'])
    const other = f['vigil:2026-10-30:actor:a-other'].properties
    expect(other.actors[0].country).toBeUndefined()
    expect(other.actors[0].source_ids).toEqual(['ransomlook'])
    expect(other.measures.origin_country).toBeUndefined()
    expect(other.sources.map((s) => s.id)).not.toContain('misp-galaxy')
  })

  it('raises the EPSS alert only on a current score with known ransomware use', () => {
    const f = byId(buildFeed(rows(), NOW))
    expect(f['vigil:kev:CVE-2026-0001'].properties).toMatchObject({
      tier: 'anomaly',
      indicator_id: 'VG-IND-6',
      direction: 'supports',
    })
    expect(f['vigil:kev:CVE-2026-0001'].properties.baseline_ref.type).toBe('fixed')
    const stale = f['vigil:kev:CVE-2026-0002'].properties
    expect(stale).toMatchObject({ tier: 'routine', indicator_id: 'VG-IND-5' })
    expect(stale.title).toContain('EPSS 0.90 (not current)')
    expect(f['vigil:kev:CVE-2026-0003'].properties.sources.map((s) => s.id)).toEqual(['cisa-kev'])
  })

  it('raises no EPSS alert on a current high score without known ransomware use', () => {
    const r = rows()
    r.kev.push({
      cve_id: 'CVE-2026-0004',
      kev_date: '2026-10-29',
      epss_score: 0.95,
      epss_date: '2026-10-30',
      ransomware_use: false,
    })
    const p = byId(buildFeed(r, NOW))['vigil:kev:CVE-2026-0004'].properties
    expect(p).toMatchObject({ tier: 'routine', indicator_id: 'VG-IND-5' })
    expect(p.baseline_ref).toBeUndefined()
  })

  it('states the whole EPSS alert rule in method.md (ideas#338)', () => {
    const method = readFileSync(join(ROOT, 'doctrine/method.md'), 'utf8').replace(/\s+/g, ' ')
    expect(method).toContain('known ransomware use')
    expect(method).toContain(`at least ${EPSS_ALERT}`)
    expect(method).toContain(`within ${EPSS_CURRENT_DAYS} days`)
    // The epss job runs after FIRST's 13:30 UTC release (afterUtc, workers/src/feeds/registry.js).
    expect(method).not.toContain('one release behind')
    expect(method).toContain('after 15:00 UTC')
  })

  it('states the breach-notice window by filing date in method.md and API.md', () => {
    const flat = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\s+/g, ' ')
    const method = flat('doctrine/method.md')
    const api = flat('docs/API.md')
    // The wording before notices were counted by filing date.
    expect(method).not.toContain('disclosures first seen from seven days before')
    expect(api).not.toContain('disclosures Vigil first saw from midnight UTC seven days before')
    expect(method).toContain('disclosures filed from seven days before')
    expect(api).toContain('disclosures filed from seven days before')
    for (const text of [method, api]) {
      expect(text).toContain(`filed up to ${LATE_NOTICE_DAYS} days before it`)
    }
  })

  it('names the regulator and the scope of people affected', () => {
    const f = byId(buildFeed(rows(), NOW))
    expect(f['vigil:disclosure:d1'].properties.title).toBe(
      'Example Corp reported a data breach to the California attorney general; 12,345 people affected in that state'
    )
    expect(f['vigil:disclosure:d2'].properties.title).toBe(
      'Listed Inc reported a data breach to the SEC (Form 8-K Item 1.05)'
    )
  })

  it('names HHS, not a state attorney general, for an HHS OCR report', () => {
    const input = rows()
    input.disclosures = [
      {
        id: 'h1',
        company_name: 'Co H',
        source: 'hhs-ocr',
        filed_date: '2026-10-28',
        first_seen: '2026-10-29T10:00:00Z',
        persons_affected: 900,
        persons_affected_scope: 'total',
      },
    ]
    const p = byId(buildFeed(input, NOW))['vigil:disclosure:h1'].properties
    expect(p.title).toBe(
      "Co H reported a data breach to HHS's Office for Civil Rights; 900 people affected"
    )
    expect(p.sources).toHaveLength(1)
    expect(p.sources[0]).toMatchObject({ id: 'hhs-ocr', licence: 'US public domain' })
  })

  it("labels a state notice with its own state, never another state's", () => {
    const input = rows()
    input.disclosures = Object.keys(STATE_AG).map((source, i) => ({
      id: `s${i}`,
      company_name: `Co ${i}`,
      source,
      filed_date: '2026-10-28',
      first_seen: '2026-10-29T10:00:00Z',
      filing_url: `https://example.org/${source}`,
    }))
    input.disclosures.push({
      id: 'sx',
      company_name: 'Co X',
      source: 'zz-ag',
      filed_date: '2026-10-28',
      first_seen: '2026-10-29T10:00:00Z',
    })
    const fc = buildFeed(input, NOW)
    const f = byId(fc)
    Object.entries(STATE_AG).forEach(([source, [, name]], i) => {
      const p = f[`vigil:disclosure:s${i}`].properties
      expect(p.title).toBe(`Co ${i} reported a data breach to the ${name} attorney general`)
      expect(p.sources).toHaveLength(1)
      expect(p.sources[0]).toMatchObject({
        id: source,
        publisher: `${name} Attorney General`,
        url: `https://example.org/${source}`,
      })
    })
    // Vermont was labelled "State attorneys general (CA, WA, OR)" until 26 Nov 2026.
    const vt = f[`vigil:disclosure:s${Object.keys(STATE_AG).indexOf('vt-ag')}`].properties
    expect(vt.sources[0].publisher).toBe('Vermont Attorney General')
    // A registry this list does not know is never credited to the others.
    const unknown = f['vigil:disclosure:sx'].properties
    expect(unknown.sources[0].publisher).toBe('State attorney general')
    expect(unknown.title).toBe('Co X reported a data breach to the state attorney general')
    // Only the summary, which rests on every registry, lists them together.
    const listed = fc.features[0].properties.sources.find((s) => s.id === 'state-ag-notices')
    expect(listed.publisher).toBe('State attorneys general (CA, WA, OR, VT, MT, SC, ID, DE)')
  })

  it('counts breach notices by filing date and names a backfill apart', () => {
    const title = (counts) =>
      summaryTitle(buildFeed({ ...rows(), counts: { ...rows().counts, ...counts } }, NOW))
    expect(title({ disclosuresFiledEarlier: 8693 })).toMatch(
      /; 2 breach notices filed since 23 Oct; 8,693 older breach notices first seen since 23 Oct, filed before it$/
    )
    expect(title({ disclosuresFiledEarlier: 1 })).toMatch(
      /; 1 older breach notice first seen since 23 Oct, filed before it$/
    )
    // Zero, failed or absent: the clause is left out, never stated as zero.
    for (const n of [0, null, undefined, Number.NaN]) {
      const t = title({ disclosuresFiledEarlier: n })
      expect(t).toMatch(/; 2 breach notices filed since 23 Oct$/)
      expect(t).not.toContain('older breach')
    }
  })

  it('lists late-posted notices with both dates and says how many of the older ones it lists', () => {
    const late = (n) =>
      Array.from({ length: n }, (_, i) => ({
        id: `late${i}`,
        company_name: `Late ${i}`,
        source: 'wa-ag',
        filed_date: '2026-10-18',
        first_seen: '2026-10-30T03:16:00Z',
        persons_affected: i === 0 ? 2500 : null,
        persons_affected_scope: i === 0 ? 'state_residents' : null,
      }))
    const build = (lateDisclosures, counts) =>
      buildFeed({ ...rows(), lateDisclosures, counts: { ...rows().counts, ...counts } }, NOW)
    const fc = build(late(2), { disclosuresFiledEarlier: 9, disclosuresLate: 2 })
    expect(byId(fc)['vigil:disclosure:late0'].properties.title).toBe(
      'Late 0 reported a data breach to the Washington attorney general; 2,500 people affected in that state (filed 18 Oct 2026; first seen by Vigil 30 Oct 2026)'
    )
    expect(summaryTitle(fc)).toMatch(
      /; 9 older breach notices first seen since 23 Oct, filed before it \(2 filed since 24 Aug listed in this feed\)$/
    )
    expect(
      summaryTitle(build(late(2), { disclosuresFiledEarlier: 2, disclosuresLate: 2 }))
    ).toMatch(/filed before it \(all listed in this feed\)$/)
    // A capped page: the database's count, and how many the feed holds.
    expect(
      summaryTitle(build(late(2), { disclosuresFiledEarlier: 9, disclosuresLate: 5 }))
    ).toMatch(/filed before it \(5 filed since 24 Aug; the latest 2 in this feed\)$/)
    // No late rows, or the read failed: the clause is as it was.
    for (const [rowsIn, n] of [
      [[], 0],
      [[], null],
    ]) {
      expect(
        summaryTitle(build(rowsIn, { disclosuresFiledEarlier: 9, disclosuresLate: n }))
      ).toMatch(/; 9 older breach notices first seen since 23 Oct, filed before it$/)
    }
    // A notice filed in the window names no extra dates.
    expect(byId(fc)['vigil:disclosure:d1'].properties.title).not.toContain('first seen')
  })

  it('queries breach notices by filing date, and counts the earlier-filed apart', () => {
    const src = readFileSync(resolve(ROOT, 'api/feed.js'), 'utf8')
    const list = src.match(/`victim_disclosures\?select=id,company_name[^`]*`/)[0]
    expect(list).toContain('&filed_date=gte.${since.disclosures}&')
    expect(list).not.toContain('first_seen=gte.')
    expect(list).toContain('order=filed_date.desc')
    expect(list).not.toContain('hhs-ocr')
    const earlier = src.match(/`victim_disclosures\?select=id&[^`]*`/)[0]
    expect(earlier).toContain('first_seen=gte.${since.disclosures}T00:00:00Z')
    expect(earlier).toContain('filed_date=lt.${since.disclosures}')
    expect(src).toContain('disclosuresFiledEarlier: earlierPage.count')
    // Late-posted notices: first seen in the window, filed before it and since the late cut-off.
    const late = [...src.matchAll(/`victim_disclosures\?select=id,company_name[^`]*`/g)][1][0]
    expect(late).toContain('first_seen=gte.${since.disclosures}T00:00:00Z')
    expect(late).toContain(
      'and=(filed_date.gte.${since.disclosuresLate},filed_date.lt.${since.disclosures})'
    )
    expect(src).toContain('disclosuresLate: latePage.count')
  })

  it("gives CISA's ADP assessment its own line, never labelled KEV, and marks what KEV lacks", () => {
    const fc = buildFeed(rows(), NOW)
    const f = byId(fc)
    const listed = f['vigil:adp:CVE-2026-0001'].properties
    const unlisted = f['vigil:adp:CVE-2026-0009'].properties
    expect(listed.title).toBe(
      "CISA's ADP assessment of CVE-2026-0001 (Acme Gateway): exploitation active (assessed 29 Oct 2026)"
    )
    expect(unlisted.title).toBe(
      "CISA's ADP assessment of CVE-2026-0009: exploitation active (assessed 27 Oct 2026); not in Vigil's copy of CISA's KEV catalog"
    )
    for (const p of [listed, unlisted]) {
      expect(p.title).not.toMatch(/added to CISA's KEV/)
      expect(p.sources.map((s) => s.id)).toEqual(['cisa-vulnrichment'])
      expect(p.sources[0]).toMatchObject({
        publisher: 'CISA',
        licence: 'CC0-1.0',
        independence_group: 'cisa',
      })
      expect(p).toMatchObject({
        tier: 'routine',
        status_class: 'reported',
        warning_problem_id: 'VG-WP-2',
      })
      expect(p).not.toHaveProperty('indicator_id')
    }
    // The source's own time, never the request time.
    expect(listed.data_as_of).toBe('2026-10-29T14:02:11Z')
    expect(unlisted.data_as_of).toBe('2026-10-27T09:00:00Z')
    expect(listed.measures).toMatchObject({
      in_kev: true,
      kev_date: '2026-10-28',
      automatable: 'yes',
    })
    expect(unlisted.measures).toMatchObject({
      in_kev: false,
      kev_date: null,
      technical_impact: 'partial',
    })
    // A CVE Vigil holds no product for names no organization.
    expect(unlisted.us_person_data).toBe('none')
    expect(listed.us_person_data).toBe('organizations')
    // KEV's own item for the same CVE is untouched.
    expect(f['vigil:kev:CVE-2026-0001'].properties.title).toMatch(/added to CISA's KEV catalog/)
    expect(fc.attribution).toContain('CISA Vulnrichment (CC0)')
  })

  it('states the ADP count and leaves out the KEV tally when the rows are not all of them', () => {
    const title = summaryTitle(
      buildFeed({ ...rows(), counts: { ...rows().counts, adp: 140 } }, NOW)
    )
    expect(title).toContain(
      "140 CVEs CISA's ADP assessed as exploitation active since 23 Oct (the latest 2 in this feed)"
    )
    expect(title).not.toContain('copy of KEV')
    const failed = summaryTitle(
      buildFeed({ ...rows(), counts: { ...rows().counts, adp: null } }, NOW)
    )
    expect(failed).toContain(
      "count unavailable for CVEs CISA's ADP assessed as exploitation active since 23 Oct"
    )
  })

  it('takes KEV product names from vendor and product, else the description', () => {
    expect(subjectOf({ vendor: 'Acme', product: 'Gateway' })).toBe('Acme Gateway')
    expect(subjectOf({ vendor: 'ServiceNow', product: 'ServiceNow AI Platform' })).toBe(
      'ServiceNow AI Platform'
    )
    expect(subjectOf({ description: 'Foo Server contains a path traversal' })).toBe('Foo Server')
  })

  it('keeps its sector map equal to the doctrine register', () => {
    const reg = JSON.parse(readFileSync(join(ROOT, 'doctrine', 'ncf_map.json'), 'utf8'))
    expect(SECTOR_MAP).toEqual(reg.sector_map)
  })

  it("passes the doctrine kit's tradecraft linter", () => {
    const py = ['python3', 'python'].find((cmd) => spawnSync(cmd, ['--version']).status === 0)
    if (!py) return // no Python on this machine; CI has it
    // Without a health block, and with one carrying the stall and the summary's caveat.
    // The first carries a late-posted breach notice too.
    const late = {
      id: 'late1',
      company_name: 'Late Posting LLC',
      source: 'wa-ag',
      filed_date: '2026-10-18',
      first_seen: '2026-10-30T03:16:00Z',
    }
    for (const fc of [
      buildFeed(
        {
          ...rows(),
          lateDisclosures: [late],
          counts: { ...rows().counts, disclosuresFiledEarlier: 3, disclosuresLate: 1 },
        },
        NOW
      ),
      buildFeed({ ...rows(), health: healthBlock(healthRows()) }, NOW),
    ]) {
      const file = join(mkdtempSync(join(tmpdir(), 'vigil-feed-')), 'feed.geojson')
      writeFileSync(file, JSON.stringify(fc))
      const run = spawnSync(
        py,
        [join(ROOT, 'doctrine/kit/tic.py'), 'lint', file, '--doctrine', join(ROOT, 'doctrine')],
        {
          encoding: 'utf8',
        }
      )
      expect(run.stdout).toContain('Result: PASS')
      expect(run.status).toBe(0)
    }
    // Two linter runs: 9.1 s on a slow drive, past the 5 s default.
  }, 60_000)
})

describe('the health block (migration 163)', () => {
  const health = () => healthBlock(healthRows())

  it('marks a stalled RansomLook as stalled, so its lane is not read', () => {
    const rl = health().ransomlook
    expect(rl).toEqual({
      state: 'stalled',
      last_ok: '2026-10-30T17:45:39Z',
      checked_at: '2026-10-30T17:45:39Z',
      last_status: 'success',
      last_new: '2026-10-29T22:15:39Z',
      stall_after_hours: 18,
      detail:
        'Runs, but has added no record since 22:15 UTC on 29 Oct 2026, more than its 18-hour limit',
      feeds: ['ransomlook'],
    })
    expect(laneRead(rl)).toBe(false)
  })

  it('times a stall from when the count began, for a feed with nothing new since (167)', () => {
    const rows = healthRows().map((r) =>
      r.feed_id === 'ransomlook'
        ? { ...r, last_new_at: null, new_counted_since: '2026-10-29T22:15:39+00:00' }
        : r
    )
    const rl = healthBlock(rows).ransomlook
    expect(rl.last_new).toBeNull()
    expect(rl.detail).toBe(
      'Runs, but has added no record since 22:15 UTC on 29 Oct 2026, more than its 18-hour limit'
    )
  })

  it("takes Vigil's own lane from the worse of the claims and the trend recompute", () => {
    const vigil = health().vigil
    expect(vigil.state).toBe('stalled')
    expect(vigil.feeds).toEqual(['ransomlook', 'data-quality'])
    expect(vigil.detail).toMatch(/^ransomlook: Runs, but has added no record since/)
    expect(laneRead(vigil)).toBe(false)

    // With RansomLook working, the lane was last read when the earlier of the two was.
    const working = healthRows().map((r) =>
      r.feed_id === 'ransomlook' ? { ...r, stalled: false, last_new_at: r.last_success_at } : r
    )
    const ok = healthBlock(working).vigil
    expect(ok).toMatchObject({
      state: 'fresh',
      last_ok: '2026-10-30T17:45:39Z',
      checked_at: '2026-10-30T17:45:39Z',
    })
    expect(laneRead(ok)).toBe(true)
  })

  it('leaves a lane unread when the latest attempt failed', () => {
    const sec = health()['sec-edgar']
    expect(sec.last_ok).toBe('2026-10-30T10:00:00Z')
    expect(sec.checked_at).toBe('2026-10-30T16:00:00Z')
    expect(laneRead(sec)).toBe(false)
  })

  it('reads a late daily feed as read, as the kit does, and names the job behind each state', () => {
    const h = health()
    for (const lane of Object.keys(STATE_AG)) {
      expect(h[lane]).toMatchObject({ state: 'late', feeds: ['state-breach-notices'] })
      expect(laneRead(h[lane])).toBe(true)
    }
    expect(laneRead(h['cisa-kev'])).toBe(true)
  })

  it('says when a feed last brought something only for feeds watched for stalls', () => {
    const h = health()
    expect(h['cisa-kev']).not.toHaveProperty('last_new')
    expect(h['cisa-kev']).not.toHaveProperty('stall_after_hours')
  })

  it('gives no last_new on the state lanes, which share one job, and names that job in a stall', () => {
    const watched = (stalled) =>
      healthBlock(
        healthRows().map((r) =>
          r.feed_id === 'state-breach-notices' ? { ...r, stall_after_minutes: 10080, stalled } : r
        )
      )
    for (const lane of Object.keys(STATE_AG)) {
      const ok = watched(false)[lane]
      expect(ok).not.toHaveProperty('last_new')
      expect(ok).not.toHaveProperty('stall_after_hours')
      expect(ok.last_ok).toBe('2026-10-29T17:47:03Z')
      const stalled = watched(true)[lane]
      expect(stalled.state).toBe('stalled')
      expect(stalled).not.toHaveProperty('last_new')
      expect(stalled.detail).toMatch(
        /^state-breach-notices, one job for every state registry: Runs, but has added no record since/
      )
    }
  })

  it('reads a feed the database did not return as never, not as fine', () => {
    const h = healthBlock(healthRows().filter((r) => r.feed_id !== 'cisa-kev'))
    expect(h['cisa-kev']).toMatchObject({ state: 'never', last_ok: null, checked_at: null })
    expect(laneRead(h['cisa-kev'])).toBe(false)
  })

  it('is null when feed_health could not be read, and the feed then carries no block', () => {
    expect(healthBlock(null)).toBeNull()
    expect(buildFeed(rows(), NOW)).not.toHaveProperty('health')
    expect(buildFeed({ ...rows(), health: healthBlock(null) }, NOW)).not.toHaveProperty('health')
  })

  it('names a lane for every source an item can come from, so none falls back to the program', () => {
    const fc = buildFeed({ ...rows(), health: health() }, NOW)
    const firstSources = new Set(fc.features.map((f) => f.properties.sources[0].id))
    for (const id of firstSources) expect(Object.keys(fc.health)).toContain(id)
    expect(new Set(Object.keys(HEALTH_LANES))).toEqual(
      new Set([
        'ransomlook',
        'cisa-kev',
        'cisa-vulnrichment',
        'cisa-ics',
        'sec-edgar',
        'hhs-ocr',
        'threatcluster',
        'ca-ag',
        'wa-ag',
        'or-ag',
        'vt-ag',
        'mt-ag',
        'sc-ag',
        'id-ag',
        'de-ag',
        'vigil',
      ])
    )
    expect(HEALTH_FEEDS).toEqual([
      'ransomlook',
      'cisa-kev',
      'cisa-vulnrichment',
      'cisa-ics',
      'sec-edgar',
      'hhs-ocr-breaches',
      'threatcluster',
      'state-breach-notices',
      'data-quality',
    ])
  })

  it('adds a caveat to the summary while RansomLook is stalled, and none otherwise', () => {
    const stalled = buildFeed({ ...rows(), health: health() }, NOW)
    expect(summaryTitle(stalled)).toMatch(
      /\. RansomLook has relayed no new claim since 22:15 UTC on 29 Oct 2026, longer than it goes when working, so the claim count may be incomplete$/
    )
    expect(summaryTitle(buildFeed(rows(), NOW))).not.toMatch(/RansomLook/)
    const working = healthRows().map((r) =>
      r.feed_id === 'ransomlook' ? { ...r, stalled: false } : r
    )
    expect(stallCaveat(healthBlock(working))).toBeNull()
  })
})

describe('the row floor (migration 197)', () => {
  const row = (over) => ({
    feed_id: 'threatcluster',
    state: 'fresh',
    last_status: 'success',
    last_success_at: '2026-11-23T03:16:22Z',
    last_attempt_at: '2026-11-23T03:16:22Z',
    min_rows_per_run: 500,
    last_rows: 16,
    below_floor: true,
    ...over,
  })

  it('reads the 23 Nov ThreatCluster run as degraded and says why', () => {
    const lane = healthBlock([row()]).threatcluster
    expect(lane.state).toBe('degraded')
    expect(lane.detail).toBe('Last run read 16 rows, under its floor of 500')
  })

  it('publishes degraded inside the closed list of contract states', () => {
    const published = contractHealth(healthBlock([row()]), '2026-11-23T04:00:00Z').threatcluster
    expect(published.state).toBe('stale')
    expect(published.degraded).toBe(true)
  })

  it('leaves a run at or above its floor alone', () => {
    const lane = healthBlock([row({ last_rows: 2950, below_floor: false })]).threatcluster
    expect(lane.state).toBe('fresh')
    expect(lane).not.toHaveProperty('degraded')
  })

  it('does not soften a feed that is already stale', () => {
    expect(healthBlock([row({ state: 'stale' })]).threatcluster.state).toBe('stale')
  })
})

describe('data_as_of of what Vigil computes itself, never the request time', () => {
  // RansomLook working: it last added a claim on its last run.
  const working = () =>
    healthRows().map((r) =>
      r.feed_id === 'ransomlook' ? { ...r, stalled: false, last_new_at: r.last_success_at } : r
    )
  const computed = (fc) =>
    fc.features.filter(
      (f) => f.properties.id.endsWith(':summary') || f.properties.id.includes(':actor:')
    )

  it('stamps the summary and the escalating groups with when their inputs were last taken in', () => {
    const fc = buildFeed({ ...rows(), health: healthBlock(working()) }, NOW)
    const items = computed(fc)
    expect(items.some((f) => f.properties.id.includes(':actor:'))).toBe(true)
    // The earlier of ransomlook (17:45:39) and data-quality (17:50:00).
    for (const f of items) expect(f.properties.data_as_of).toBe('2026-10-30T17:45:39Z')
    expect(fc.generated_at).toBe('2026-10-30T18:00:00Z')
  })

  it('keeps that time when the worker stops, so a reader sees Vigil age', () => {
    const later = new Date('2026-10-31T06:00:00Z')
    const fc = buildFeed({ ...rows(), health: healthBlock(working()) }, later)
    for (const f of computed(fc)) expect(f.properties.data_as_of).toBe('2026-10-30T17:45:39Z')
    expect(fc.generated_at).toBe('2026-10-31T06:00:00Z')
  })

  it('uses the last claim that arrived while RansomLook is stalled', () => {
    const fc = buildFeed({ ...rows(), health: healthBlock(healthRows()) }, NOW)
    for (const f of computed(fc)) expect(f.properties.data_as_of).toBe('2026-10-29T22:15:39Z')
  })

  it('falls back to the newest claim day without the health block, and to the request time only with nothing', () => {
    const claims = [{ discovered_date: '2026-10-28' }, { discovered_date: '2026-10-30' }, {}]
    expect(computedAsOf(null, claims, 'REQUEST')).toBe('2026-10-30T00:00:00Z')
    expect(computedAsOf(null, [], 'REQUEST')).toBe('REQUEST')
    const fc = buildFeed(rows(), NOW)
    for (const f of computed(fc)) expect(f.properties.data_as_of).not.toBe('2026-10-30T18:00:00Z')
  })
})

describe('CISA ICS advisories', () => {
  it('lists each as a notice with no indicator, and the summary states the count', () => {
    const fc = buildFeed(rows(), NOW)
    const p = byId(fc)['vigil:ics:ICSA-26-301-01'].properties
    expect(p).toMatchObject({
      tier: 'routine',
      status_class: 'reported',
      requirement_ids: ['VG-PIR-2'],
      measures: { cvss: 8.1, cves: 2 },
    })
    expect(p).not.toHaveProperty('indicator_id')
    expect(p.sources.map((s) => s.id)).toEqual(['cisa-ics'])
    expect(p.title).toContain('Acme Controller (published 28 Oct 2026)')
    expect(byId(fc)['vigil:2026-10-30:summary'].properties.title).toContain(
      '1 CISA ICS advisory published since 23 Oct'
    )
  })
})

describe('leak-site text is plain text', () => {
  it('strips markup from claim titles and actor names, and caps them', () => {
    const r = rows()
    r.claims[0] = {
      ...r.claims[0],
      victim_name: `Example<br>Dental <script>x</script>${'y'.repeat(400)}`,
    }
    r.actorNames['a-akira'] = 'Ak<i>ira</i>'
    r.actors[0] = { ...r.actors[0], name: 'Ak<i>ira</i>' }
    const fc = buildFeed(r, NOW)
    for (const f of fc.features) {
      expect(f.properties.title).not.toMatch(/[<>]/)
      for (const a of f.properties.actors || []) {
        expect(a.name).not.toMatch(/[<>]/)
        expect(a.name.length).toBeLessThanOrEqual(200)
      }
    }
  })
})
