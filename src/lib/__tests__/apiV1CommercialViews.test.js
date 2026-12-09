// @vitest-environment node
/**
 * The keyed API (api/v1) serves claims and group names only from the *_commercial views.
 *
 * Each handler runs against a stand-in for the database client that records every table or view
 * a query names. A read of `incidents` or `threat_actors` fails the test, so a later change cannot
 * put a restricted source's rows back behind an API key without it showing here.
 */
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ACTOR_A = '11111111-1111-4111-8111-111111111111'
const ACTOR_B = '22222222-2222-4222-8222-222222222222'
const INCIDENT_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

const TABLES = {
  incidents_commercial: [
    {
      incident_id: INCIDENT_1,
      actor_id: ACTOR_A,
      victim_name: 'Example Corp',
      incident_date: '2026-11-30',
      discovered_date: '2026-12-01',
      claim_date: '2026-12-01',
      sources: ['ransomlook'],
      victim_country: 'US',
      victim_country_source: 'ransomlook',
      victim_country_withheld: false,
      victim_sector: 'manufacturing',
      victim_website: null,
      status: 'claimed',
      source_url: null,
      detail_withheld: false,
    },
    {
      incident_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      actor_id: ACTOR_B, // a group the actors view leaves out
      victim_name: 'Second Example LLC',
      incident_date: null,
      discovered_date: '2026-12-02',
      claim_date: null,
      sources: ['ransomlook'],
      victim_country: null,
      victim_country_source: null,
      victim_country_withheld: true,
      victim_sector: null,
      victim_website: null,
      status: null,
      source_url: null,
      detail_withheld: true,
    },
  ],
  threat_actors_commercial: [{ actor_id: ACTOR_A, name: 'Example Group', listed_by: 'claims' }],
  iocs: [
    {
      id: 'ioc-1',
      type: 'domain',
      value: 'example.invalid',
      actor_id: ACTOR_A,
      created_at: '2026-12-01T00:00:00Z',
    },
  ],
  vulnerabilities: [],
}

const reads = []

/** A query builder that records its table, applies eq/in filters and resolves like the client does. */
function builder(table) {
  let rows = [...(TABLES[table] || [])]
  let single = false
  const q = {
    select: () => q,
    eq: (col, val) => {
      rows = rows.filter((r) => r[col] === val)
      return q
    },
    in: (col, vals) => {
      rows = rows.filter((r) => vals.includes(r[col]))
      return q
    },
    ilike: () => q,
    gte: () => q,
    lte: () => q,
    or: () => q,
    contains: () => q,
    order: () => q,
    range: () => q,
    limit: () => q,
    single: () => {
      single = true
      return q
    },
    maybeSingle: () => {
      single = true
      return q
    },
    then: (resolve, reject) =>
      Promise.resolve(
        single
          ? { data: rows[0] ?? null, error: null }
          : { data: rows, error: null, count: rows.length }
      ).then(resolve, reject),
  }
  return q
}

vi.mock('../../../api/_lib/auth.js', () => {
  const json = (body, status = 200, headers = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  return {
    supabase: {
      from: (table) => {
        reads.push(table)
        return builder(table)
      },
    },
    validateApiKey: async () => ({
      keyId: 'key-1',
      userId: 'user-1',
      tier: 'team',
      scopes: ['read'],
      rateLimits: { perMinute: 60, perDay: 10000 },
    }),
    hasScope: () => true,
    logRequest: async () => {},
    checkRateLimit: async () => ({ allowed: true, remaining: 59, resetIn: 60 }),
    getRateLimitHeaders: () => ({}),
    getRotationWarningHeaders: () => ({}),
    errorResponse: (message, status = 400, headers = {}) =>
      json({ error: message }, status, headers),
    jsonResponse: json,
  }
})

const { default: incidents } = await import('../../../api/v1/incidents.js')
const { default: actors } = await import('../../../api/v1/actors.js')
const { default: iocs } = await import('../../../api/v1/iocs.js')
const { default: exportData } = await import('../../../api/v1/export.js')

const get = (path) =>
  new Request(`https://vigil.example${path}`, { headers: { authorization: 'Bearer vgl_test' } })

const RESTRICTED = ['incidents', 'threat_actors']
const expectNoRestrictedRead = () => {
  for (const table of RESTRICTED) expect(reads).not.toContain(table)
}

beforeEach(() => {
  reads.length = 0
})

describe('GET /api/v1/incidents', () => {
  it('lists claims from incidents_commercial and names groups from threat_actors_commercial', async () => {
    const res = await incidents(get('/api/v1/incidents'))
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(reads).toContain('incidents_commercial')
    expect(reads).toContain('threat_actors_commercial')
    expectNoRestrictedRead()

    expect(body.pagination.total).toBe(2)
    const [first, second] = body.data
    expect(first.id).toBe(INCIDENT_1)
    expect(first).not.toHaveProperty('incident_id')
    expect(first).not.toHaveProperty('source')
    expect(first).not.toHaveProperty('raw_data')
    expect(first.sources).toEqual(['ransomlook'])
    expect(first.threat_actor).toEqual({ id: ACTOR_A, name: 'Example Group' })
    // A group the actors view leaves out gets no name; the withheld flags pass through.
    expect(second.threat_actor).toBeNull()
    expect(second.victim_country_withheld).toBe(true)
    expect(second.detail_withheld).toBe(true)
  })

  it('looks one claim up by id in the view', async () => {
    const res = await incidents(get(`/api/v1/incidents?id=${INCIDENT_1}`))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.id).toBe(INCIDENT_1)
    expect(body.data.threat_actor.name).toBe('Example Group')
    expectNoRestrictedRead()
  })

  it('answers 404 for a claim the view does not hold', async () => {
    const res = await incidents(get('/api/v1/incidents?id=cccccccc-cccc-4ccc-8ccc-cccccccccccc'))
    expect(res.status).toBe(404)
    expectNoRestrictedRead()
  })
})

describe('GET /api/v1/actors', () => {
  it('lists groups from threat_actors_commercial with id, name and listed_by only', async () => {
    const res = await actors(get('/api/v1/actors'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(reads).toEqual(['threat_actors_commercial'])
    expect(body.data).toEqual([{ id: ACTOR_A, name: 'Example Group', listed_by: 'claims' }])
  })

  it('looks one group up by id in the view, and answers 404 for one it leaves out', async () => {
    const found = await actors(get(`/api/v1/actors?id=${ACTOR_A}`))
    expect(found.status).toBe(200)
    expect((await found.json()).data).toEqual({
      id: ACTOR_A,
      name: 'Example Group',
      listed_by: 'claims',
    })

    const missing = await actors(get(`/api/v1/actors?id=${ACTOR_B}`))
    expect(missing.status).toBe(404)
    expectNoRestrictedRead()
  })

  it.each(['trend_status=ESCALATING', 'country=RU', 'sector=healthcare'])(
    'answers 400 for the filter %s, which the view cannot apply',
    async (filter) => {
      const res = await actors(get(`/api/v1/actors?${filter}`))
      expect(res.status).toBe(400)
      expect(reads).toEqual([])
    }
  )
})

describe('GET /api/v1/iocs', () => {
  it("names an indicator's group from threat_actors_commercial", async () => {
    const res = await iocs(get('/api/v1/iocs'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data[0].threat_actor).toEqual({ id: ACTOR_A, name: 'Example Group' })
    expect(reads).toContain('threat_actors_commercial')
    expectNoRestrictedRead()
  })
})

describe('GET /api/v1/export', () => {
  it.each(['incidents', 'actors', 'iocs'])(
    'exports %s without reading a restricted table',
    async (type) => {
      const res = await exportData(get(`/api/v1/export?type=${type}&format=json`))
      expect(res.status).toBe(200)
      expectNoRestrictedRead()
    }
  )

  it('exports claims in the API shape, for each format', async () => {
    const json = await (await exportData(get('/api/v1/export?type=incidents&format=json'))).json()
    const rows = json.data ?? json
    expect(rows[0].id).toBe(INCIDENT_1)
    expect(rows[0].threat_actor).toEqual({ id: ACTOR_A, name: 'Example Group' })

    for (const format of ['splunk', 'elastic', 'sentinel', 'csv']) {
      const res = await exportData(get(`/api/v1/export?type=incidents&format=${format}`))
      expect(res.status).toBe(200)
    }
    expectNoRestrictedRead()
  })

  it('gives every STIX threat-actor a created and a modified time', async () => {
    const res = await exportData(get('/api/v1/export?type=actors&format=stix'))
    expect(res.status).toBe(200)
    const bundle = await res.json()
    const actor = (bundle.objects || bundle.data?.objects).find((o) => o.type === 'threat-actor')
    expect(actor.name).toBe('Example Group')
    expect(actor.created).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(actor.modified).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })
})

describe('api/v1 source', () => {
  it.each(['incidents.js', 'actors.js', 'iocs.js', 'export.js'])(
    '%s names no restricted table',
    (file) => {
      const source = readFileSync(new URL(`../../../api/v1/${file}`, import.meta.url), 'utf8')
      expect(source).not.toMatch(/\.from\(\s*['"`](incidents|threat_actors)['"`]\s*\)/)
      expect(source).not.toMatch(/threat_actors\s*[!(]/)
    }
  )
})
