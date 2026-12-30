/**
 * What the keyed API may serve about claims and groups.
 *
 * Callers may reuse what the API returns, so /api/v1 reads claims and group names from the
 * *_commercial views (migrations 160 and 162), as the public feeds do. The views leave out a
 * claim that no cleared source reported and withhold the fields a restricted source supplied;
 * source_licences decides which sources are cleared. Nothing here reads incidents or
 * threat_actors directly.
 */

export const INCIDENT_VIEW = 'incidents_commercial'
export const ACTOR_VIEW = 'threat_actors_commercial'

export const INCIDENT_COLUMNS = [
  'incident_id',
  'actor_id',
  'victim_name',
  'incident_date',
  'discovered_date',
  'claim_date',
  'sources',
  'victim_country',
  'victim_country_source',
  'victim_country_withheld',
  'victim_sector',
  'victim_website',
  'status',
  'source_url',
  'detail_withheld',
].join(',')

export const ACTOR_COLUMNS = 'actor_id,name,listed_by'

// Filters the actors endpoint took before it read the view. The view has no such columns.
export const UNSUPPORTED_ACTOR_FILTERS = ['trend_status', 'country', 'sector']

const ID_CHUNK = 100

/**
 * Names of the groups behind a page of claims, from the actors view.
 * A group the view leaves out gets no name.
 * @param {object} db    Supabase client
 * @param {Array}  rows  incidents_commercial rows
 * @returns {Promise<Map<string, string>>} actor_id -> name
 */
export async function actorNamesFor(db, rows) {
  const ids = [...new Set((rows || []).map((r) => r.actor_id).filter(Boolean))]
  const names = new Map()
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error } = await db
      .from(ACTOR_VIEW)
      .select('actor_id,name')
      .in('actor_id', ids.slice(i, i + ID_CHUNK))
    if (error) throw error
    for (const actor of data || []) names.set(actor.actor_id, actor.name)
  }
  return names
}

/**
 * Rows that carry an actor_id, each with the group as `threat_actor` ({ id, name }), named from
 * the actors view. A group the view leaves out comes back as null.
 */
export async function attachActorNames(db, rows) {
  const names = await actorNamesFor(db, rows)
  return (rows || []).map((row) => {
    const name = row.actor_id ? names.get(row.actor_id) : undefined
    return { ...row, threat_actor: name ? { id: row.actor_id, name } : null }
  })
}

/**
 * A view row as the API returns it: `id` for the claim, and the group as `threat_actor`.
 */
export function shapeIncident(row, actorNames = new Map()) {
  const { incident_id, ...rest } = row
  const name = row.actor_id ? actorNames.get(row.actor_id) : undefined
  return {
    id: incident_id,
    ...rest,
    threat_actor: name ? { id: row.actor_id, name } : null,
  }
}

export function shapeActor(row) {
  return { id: row.actor_id, name: row.name, listed_by: row.listed_by }
}
