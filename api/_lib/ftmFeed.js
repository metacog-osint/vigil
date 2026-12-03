/**
 * GET /api/feed?format=ftm — ransomware groups and the organizations their leak-site claims name,
 * as FollowTheMoney entities (https://followthemoney.tech/docs/), one JSON entity per line.
 *
 * Served by api/feed.js, like the STIX bundle, and under the same rules (stixFeed.js):
 * - Claims and group names come only from the *_commercial views, and only a source that
 *   source_licences clears is exported. raw_data and leak-site addresses are never read.
 * - A claim is a claim: an Event naming who claimed whom, never a statement that an attack
 *   happened. The named organization carries no topic and says it is named in a claim.
 * - A group is an Organization with topic crime.cyber. The named organization is a LegalEntity,
 *   since a claim does not say what kind of body it names.
 */
import { STIX_CAPS, stixTime, uuid5 } from './stixFeed.js'

export const FTM_CAP = STIX_CAPS.claims
const SITE = 'https://vigil.theintelligence.company'
const NAME_MAX = 384

const normalise = (id) =>
  String(id || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')

const clip = (text) => String(text).trim().slice(0, NAME_MAX)
const entityId = async (kind, key) => `vigil-${await uuid5(`ftm:${kind}:${key}`)}`
const licenceNote = (row) =>
  `Source: ${row.display_name}. Licence: ${row.licence}.${row.licence_url ? ` ${row.licence_url}` : ''}`

/**
 * @param {object} rows { licences, claims, actors } as loadFtmRows returns them
 * @returns {Promise<{entities: object[], claims: number, leftOut: number}>}
 */
export async function buildFtmEntities({ licences = [], claims = [], actors = [] }) {
  const cleared = new Map(
    licences.filter((l) => l.commercial_use === true).map((l) => [normalise(l.source_id), l])
  )
  const actorRows = new Map(actors.map((a) => [a.actor_id, a]))
  const groups = new Map()
  const named = new Map()
  const events = []
  let leftOut = 0

  const party = async (map, key, schema, name, row, note, extra = {}) => {
    if (!map.has(key)) {
      map.set(key, {
        id: await entityId(schema, key),
        schema,
        row: new Map(),
        properties: { name: [name], sourceUrl: [SITE], ...extra },
        note,
      })
    }
    const entity = map.get(key)
    entity.row.set(row.display_name, row)
    return entity
  }

  for (const c of claims) {
    const at = stixTime(c.discovered_date)
    const actor = actorRows.get(c.actor_id)
    const claimRow = (c.sources || []).map((s) => cleared.get(normalise(s))).find(Boolean)
    const victimName = c.victim_name ? clip(c.victim_name) : ''
    const actorName = actor?.name ? clip(actor.name) : ''
    // A group's name: its own catalog source if cleared, or, for a group listed only through its
    // claims, the source relaying them.
    const nameRow =
      cleared.get(normalise(actor?.source)) || (actor?.listed_by === 'claims' ? claimRow : null)
    if (!at || !actorName || !victimName || !claimRow || !nameRow) {
      leftOut += 1
      continue
    }

    const group = await party(
      groups,
      c.actor_id,
      'Organization',
      actorName,
      nameRow,
      'A ransomware group as named by the cited source.',
      { topics: ['crime.cyber'] }
    )
    const victim = await party(
      named,
      victimName,
      'LegalEntity',
      victimName,
      claimRow,
      "Named in a ransomware group's own leak-site claim. Neither this organization nor Vigil has confirmed it."
    )
    const country = c.victim_country ? ` Country as claimed or recorded: ${c.victim_country}.` : ''
    const date = at.slice(0, 10)
    events.push({
      id: await entityId('claim', c.incident_id),
      schema: 'Event',
      properties: {
        name: [clip(`${actorName} claims ${victimName} (unverified leak-site claim)`)],
        summary: [
          `A criminal group's own claim, relayed by ${claimRow.display_name} and first seen ` +
            `${date}. Neither the organization named nor Vigil has confirmed it.${country}`,
        ],
        date: [date],
        involved: [group.id, victim.id],
        publisher: [claimRow.display_name],
        sourceUrl: [SITE],
        description: [licenceNote(claimRow)],
      },
    })
  }

  const finish = ({ id, schema, properties, row, note }) => ({
    id,
    schema,
    properties: {
      ...properties,
      publisher: [...row.keys()],
      notes: [note, ...[...row.values()].map(licenceNote)],
    },
  })

  return {
    entities: [...[...groups.values()].map(finish), ...[...named.values()].map(finish), ...events],
    claims: events.length,
    leftOut,
  }
}

export const ftmLines = (entities) => entities.map((e) => `${JSON.stringify(e)}\n`).join('')

/** Reads the rows for one export. Any failed read throws. */
export async function loadFtmRows(read, days, now) {
  const start = new Date(now.getTime() - days * 86400000).toISOString().slice(0, 10)
  const [licences, page] = await Promise.all([
    read('source_licences?select=source_id,display_name,licence,licence_url,commercial_use'),
    read(
      `incidents_commercial?select=incident_id,actor_id,victim_name,discovered_date,victim_country,sources&discovered_date=gte.${start}&order=discovered_date.desc,incident_id.asc&limit=${FTM_CAP}`,
      { count: true }
    ),
  ])
  const ids = [...new Set(page.rows.map((c) => c.actor_id).filter(Boolean))]
  const batches = []
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100).join(','))
  const [listed, catalog] = await Promise.all([
    Promise.all(
      batches.map((b) =>
        read(`threat_actors_commercial?select=actor_id,name,listed_by&actor_id=in.(${b})`)
      )
    ),
    Promise.all(batches.map((b) => read(`threat_actors?select=id,source&id=in.(${b})`))),
  ])
  const sourceById = new Map(catalog.flat().map((r) => [r.id, r.source]))
  return {
    licences,
    claims: page.rows,
    actors: listed.flat().map((a) => ({ ...a, source: sourceById.get(a.actor_id) || null })),
    total: page.count,
  }
}
