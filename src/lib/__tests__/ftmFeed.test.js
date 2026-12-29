// @vitest-environment node
/**
 * Vigil's FollowTheMoney export (api/_lib/ftmFeed.js): schema check, licences and claim wording.
 * fixtures/ftm_model.json is the part of FollowTheMoney's published model the export uses.
 */
import { describe, it, expect } from 'vitest'
import { buildFtmEntities, ftmLines, loadFtmRows, FTM_CAP } from '../../../api/_lib/ftmFeed.js'
import model from './fixtures/ftm_model.json'

const ACTOR = '11111111-1111-4111-8111-111111111111'
const LICENCES = [
  {
    source_id: 'ransomlook',
    display_name: 'RansomLook',
    licence: 'CC BY 4.0',
    licence_url: 'https://github.com/RansomLook/RansomLook',
    commercial_use: true,
  },
  {
    source_id: 'ransomware.live',
    display_name: 'Ransomware.live',
    licence: 'Non-commercial',
    licence_url: 'https://www.ransomware.live/t&c',
    commercial_use: false,
  },
]
const CLAIM = {
  incident_id: '22222222-2222-4222-8222-222222222222',
  actor_id: ACTOR,
  victim_name: 'Example Org',
  discovered_date: '2026-11-19',
  victim_country: 'US',
  sources: ['ransomlook'],
}
const GROUP = { actor_id: ACTOR, name: 'examplegroup', listed_by: 'claims', source: null }
const build = (over = {}) =>
  buildFtmEntities({ licences: LICENCES, claims: [CLAIM], actors: [GROUP], ...over })

const lineage = (name) => [name, ...model.schemata[name].extends.flatMap(lineage)]

/** Every way an entity can break FtM's model, as text. */
function problems(entities) {
  const byId = new Map(entities.map((e) => [e.id, e]))
  const out = []
  for (const e of entities) {
    const schema = model.schemata[e.schema]
    if (!schema || schema.abstract) {
      out.push(`${e.schema}: unknown or abstract schema`)
      continue
    }
    const chain = lineage(e.schema)
    const props = Object.assign({}, ...chain.map((n) => model.schemata[n].properties))
    for (const need of new Set(chain.flatMap((n) => model.schemata[n].required))) {
      if (!e.properties[need]?.length) out.push(`${e.schema}: ${need} required`)
    }
    for (const [name, values] of Object.entries(e.properties)) {
      const def = props[name]
      if (!def) {
        out.push(`${e.schema}.${name}: not a property`)
        continue
      }
      for (const v of values) {
        const max = def.maxLength || model.types.maxLength[def.type]
        if (typeof v !== 'string' || !v) out.push(`${name}: not a non-empty string`)
        else if (max && v.length > max) out.push(`${name}: too long`)
        if (def.type === 'topic' && !model.types.topic.includes(v)) out.push(`${v}: no such topic`)
        if (def.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) out.push(`${v}: not a date`)
        if (def.type === 'entity') {
          const target = byId.get(v)
          if (!target) out.push(`${name}: ${v} not in the file`)
          else if (def.range && !lineage(target.schema).includes(def.range))
            out.push(`${name}: ${target.schema} is not a ${def.range}`)
        }
      }
    }
  }
  return out
}

describe('FtM export', () => {
  it('passes the schema check', async () => {
    const long = { ...CLAIM, incident_id: 'b', victim_name: 'x'.repeat(900) }
    const { entities } = await build({ claims: [CLAIM, long] })
    expect(problems(entities)).toEqual([])
  })

  it('has a schema check that catches faults', () => {
    const bad = [{ id: 'a', schema: 'Event', properties: { colour: ['red'], involved: ['z'] } }]
    expect(problems(bad)).toEqual([
      'Event: name required',
      'Event.colour: not a property',
      'involved: z not in the file',
    ])
  })

  it('labels the named organization and the claim as a claim', async () => {
    const { entities } = await build()
    const victim = entities.find((e) => e.schema === 'LegalEntity')
    const event = entities.find((e) => e.schema === 'Event')
    expect(victim.properties.notes[0]).toContain('claim')
    expect(victim.properties.topics).toBeUndefined()
    expect(event.properties.name[0]).toBe(
      'examplegroup claims Example Org (unverified leak-site claim)'
    )
    expect(event.properties.involved).toContain(victim.id)
  })

  it('keeps ids stable and lists each party once', async () => {
    const claims = [CLAIM, { ...CLAIM, incident_id: 'c' }]
    const a = await build({ claims })
    const b = await build({ claims })
    expect(a).toEqual(b)
    expect(a.entities.map((e) => e.schema)).toEqual([
      'Organization',
      'LegalEntity',
      'Event',
      'Event',
    ])
  })

  it('leaves out a claim whose source is not cleared', async () => {
    const result = await build({ claims: [{ ...CLAIM, sources: ['ransomware.live'] }] })
    expect(result).toEqual({ entities: [], claims: 0, leftOut: 1 })
  })

  it('writes one JSON entity per line', async () => {
    const { entities } = await build()
    const lines = ftmLines(entities).trimEnd().split('\n')
    expect(lines.map((l) => JSON.parse(l))).toEqual(entities)
  })

  it('reads claims only from the commercial views, capped', async () => {
    const paths = []
    const read = async (path, opts) => {
      paths.push(path)
      if (path.startsWith('source_licences')) return LICENCES
      return opts?.count ? { rows: [CLAIM], count: 5 } : []
    }
    const rows = await loadFtmRows(read, 7, new Date('2026-11-20T18:00:00Z'))
    expect(rows.total).toBe(5)
    expect(paths.find((p) => p.startsWith('incidents'))).toMatch(
      new RegExp(`^incidents_commercial\\?.*gte\\.2026-11-13.*limit=${FTM_CAP}$`)
    )
    expect(paths.some((p) => p.startsWith('threat_actors_commercial'))).toBe(true)
  })
})
