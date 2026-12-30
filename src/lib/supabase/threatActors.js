/**
 * Threat Actors Module
 * Database queries for threat actor management
 */

import { supabase } from './client'

/** A value inside a PostgREST or() filter, quoted so a comma, bracket or quote in it is text, not syntax. */
const quoted = (value) => `"${value.replace(/[\\"]/g, '\\$&')}"`

/**
 * The name-or-alias filter for a visitor's search text. `%`, `_` and `\` are literal in the name match;
 * the alias match is exact, as before.
 */
export function searchFilter(search) {
  const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`
  return `name.ilike.${quoted(like)},aliases.cs.{${quoted(search)}}`
}

/**
 * Where a group is read from. Without an account that is `threat_actors_open` (217), which leaves out
 * the technique list, and the text of a group whose source may not be served again. The table itself
 * gives a signed-out reader only its plain columns (218), so `select('*')` on it is refused.
 */
const actorTable = (open) => (open ? 'threat_actors_open' : 'threat_actors')

export const threatActors = {
  async getAll(options = {}) {
    const {
      limit = 100,
      offset = 0,
      search = '',
      sector = '',
      trendStatus = '',
      actorType = '',
      status = '',
      originCountry = '',
      targetCountry = '',
      open = false,
    } = options

    let query = supabase
      .from(actorTable(open))
      .select('*', { count: 'exact' })
      .order('incident_velocity', { ascending: false, nullsFirst: true })
      .order('last_seen', { ascending: false, nullsFirst: false })
      .range(offset, offset + limit - 1)

    if (search) {
      query = query.or(searchFilter(search))
    }

    if (sector) {
      query = query.contains('target_sectors', [sector])
    }

    if (trendStatus) {
      query = query.eq('trend_status', trendStatus)
    }

    if (actorType) {
      query = query.ilike('actor_type', actorType)
    }

    if (status) {
      query = query.eq('status', status)
    }

    // Where the group is from. Deliberately not the same question as where it
    // attacks: a feed once wrote origin into target_countries, which had Vigil
    // asserting that the Equation Group targets the United States. The two
    // filters stay separate and are labelled separately in the interface.
    if (originCountry) {
      query = query.eq('origin_country', originCountry)
    }

    if (targetCountry) {
      query = query.contains('target_countries', [targetCountry])
    }

    return query
  },

  /**
   * Countries a group is recorded as operating from, with how many groups
   * each has. Attribution carries a confidence rating on the actor row; the
   * filter offers the countries, not a verdict on them.
   */
  async getOriginCountries() {
    return supabase
      .from('actor_origin_countries')
      .select('country_code, actors, active_actors')
      .order('actors', { ascending: false })
  },

  /** Countries groups are recorded as targeting. A different question. */
  async getTargetCountries() {
    return supabase
      .from('actor_target_countries')
      .select('country_code, actors')
      .order('actors', { ascending: false })
  },

  async getById(id) {
    return supabase
      .from('threat_actors')
      .select(
        `
        *,
        incidents:incidents(count),
        iocs:iocs(count)
      `
      )
      .eq('id', id)
      .single()
  },

  /**
   * Resolve whatever is in the URL: a uuid, a display name, or an alias.
   *
   * A link to a group is as likely to be written /actors/Qilin as
   * /actors/<uuid>, and a group is often linked to under a name it has since
   * stopped using — so the alias list is the third attempt rather than a
   * miss. Returns { data: null } for an unknown key; not finding a group is
   * an answer, not an error.
   */
  async getByIdOrName(key, { open = false } = {}) {
    if (!key) return { data: null, error: null }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)
    if (isUuid) {
      return supabase.from(actorTable(open)).select('*').eq('id', key).maybeSingle()
    }

    const byName = await supabase
      .from(actorTable(open))
      .select('*')
      .ilike('name', key)
      .limit(1)
      .maybeSingle()
    if (byName.error || byName.data) return byName

    return supabase
      .from(actorTable(open))
      .select('*')
      .contains('aliases', [key])
      .limit(1)
      .maybeSingle()
  },

  async getTopActive(days = 30, limit = 10) {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - days)

    const { data: incidentCounts, error: countError } = await supabase
      .from('incidents')
      .select('actor_id')
      .gte('discovered_date', cutoffDate.toISOString().split('T')[0])

    if (countError || !incidentCounts) {
      return supabase
        .from('threat_actors')
        .select('*')
        .gte('last_seen', cutoffDate.toISOString())
        .limit(limit)
    }

    const actorCounts = {}
    for (const inc of incidentCounts) {
      if (inc.actor_id) {
        actorCounts[inc.actor_id] = (actorCounts[inc.actor_id] || 0) + 1
      }
    }

    const topActorIds = Object.entries(actorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id)

    if (topActorIds.length === 0) {
      return { data: [], error: null }
    }

    const { data: actors, error } = await supabase
      .from('threat_actors')
      .select('*')
      .in('id', topActorIds)

    if (error || !actors) {
      return { data: [], error }
    }

    const actorsWithCounts = actors
      .map((actor) => ({
        ...actor,
        incident_count: [{ count: actorCounts[actor.id] || 0 }],
      }))
      .sort((a, b) => (b.incident_count[0]?.count || 0) - (a.incident_count[0]?.count || 0))

    return { data: actorsWithCounts, error: null }
  },

  async getEscalating(limit = 10) {
    return supabase
      .from('threat_actors')
      .select('*')
      .eq('trend_status', 'ESCALATING')
      .order('incident_velocity', { ascending: false })
      .limit(limit)
  },

  async getTrendSummary() {
    const [escalating, stable, declining] = await Promise.all([
      supabase
        .from('threat_actors')
        .select('id', { count: 'exact', head: true })
        .eq('trend_status', 'ESCALATING'),
      supabase
        .from('threat_actors')
        .select('id', { count: 'exact', head: true })
        .eq('trend_status', 'STABLE'),
      supabase
        .from('threat_actors')
        .select('id', { count: 'exact', head: true })
        .eq('trend_status', 'DECLINING'),
    ])

    return {
      escalating: escalating.count || 0,
      stable: stable.count || 0,
      declining: declining.count || 0,
    }
  },
}

export default threatActors
