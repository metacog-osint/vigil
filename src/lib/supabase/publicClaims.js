/**
 * Public Claims Module
 *
 * Leak-site claims for the pages that open without an account. They list only
 * claims RansomLook reported (CC BY 4.0), as /api/feed does: Ransomware.live's
 * terms do not allow its rows to be served again. The reads go through
 * `incidents_commercial` (160), which also blanks any field another source
 * filled in, and group names come from `threat_actors_commercial` (162). That
 * view also passes Ransomwatch rows, so the source is filtered here as well.
 *
 * Names are the text each leak site posted. Addresses in them are defanged
 * before they reach a page.
 */

import { supabase } from './client'
import { dateDaysAgo, tally } from './counts'
import { defang } from '../defang'

export const PUBLIC_CLAIMS_SOURCE = 'ransomlook'
export const PUBLIC_CLAIMS_PAGE = 50

const CLAIM_COLUMNS =
  'incident_id, actor_id, victim_name, discovered_date, victim_country, victim_sector'

// The API returns at most this many rows per request, so longer reads are paged.
const READ_SIZE = 1000

const claims = (columns, options) =>
  supabase
    .from('incidents_commercial')
    .select(columns, options)
    .contains('sources', [PUBLIC_CLAIMS_SOURCE])

/** `%`, `_` and `\` are wildcards in a LIKE pattern; a visitor's text is literal. */
export function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`
}

async function namesFor(actorIds) {
  const ids = [...new Set(actorIds.filter(Boolean))]
  const names = {}
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await supabase
      .from('threat_actors_commercial')
      .select('actor_id, name')
      .in('actor_id', ids.slice(i, i + 100))
    for (const row of data || []) names[row.actor_id] = row.name
  }
  return names
}

const shape = (row, names) => ({
  id: row.incident_id,
  actorId: row.actor_id,
  actor: names[row.actor_id] ?? null,
  victim: defang(row.victim_name),
  date: row.discovered_date,
  sector: row.victim_sector,
  country: row.victim_country,
})

export const publicClaims = {
  /** Group names (threat_actors_commercial) for a list of group ids. */
  namesFor,

  /**
   * One page of claims, newest first, with the exact number that match.
   * @param {{ search?: string, actorId?: string, days?: number|null, offset?: number, limit?: number }} options
   *   `days` counts back from today, UTC, today included; null is every claim held.
   */
  async list({ search = '', actorId = '', days = 7, offset = 0, limit = PUBLIC_CLAIMS_PAGE } = {}) {
    let query = claims(CLAIM_COLUMNS, { count: 'exact' })
      .order('discovered_date', { ascending: false })
      .order('incident_id', { ascending: false })
      .range(offset, offset + limit - 1)
    if (days) query = query.gte('discovered_date', dateDaysAgo(days - 1))
    if (actorId) query = query.eq('actor_id', actorId)
    if (search.trim()) query = query.ilike('victim_name', likePattern(search.trim()))

    const { data, error, count } = await query
    if (error) return { data: [], count: null, error }
    const names = await namesFor(data.map((row) => row.actor_id))
    return { data: data.map((row) => shape(row, names)), count, error: null }
  },

  /** A group's latest claims, for its detail panel. */
  async forActor(actorId, { limit = 20, days = 365 } = {}) {
    return this.list({ actorId, limit, days })
  },

  /** The dates of one group's claims from `from` to `to`, both included. Null if the read fails. */
  async datesForActor(actorId, { from, to }) {
    const { data, error } = await claims('discovered_date')
      .eq('actor_id', actorId)
      .gte('discovered_date', from)
      .lte('discovered_date', to)
      .limit(READ_SIZE)
    // A full page may be cut short, and a share of part of a week would be wrong
    return error || data.length === READ_SIZE ? null : data
  },

  /**
   * Every claim's date and group from `from` (inclusive) to `to` (exclusive),
   * read in pages. Returns null if any page fails: a partial read would be a
   * wrong count.
   */
  async datesAndGroups({ from, to = null }) {
    const page = (offset, options) => {
      let query = claims('discovered_date, actor_id', options)
        .gte('discovered_date', from)
        .order('discovered_date', { ascending: true })
        .order('incident_id', { ascending: true })
        .range(offset, offset + READ_SIZE - 1)
      if (to) query = query.lt('discovered_date', to)
      return query
    }
    const first = await page(0, { count: 'exact' })
    if (first.error) return null
    const rows = [...first.data]
    const offsets = []
    for (let o = READ_SIZE; o < (first.count ?? 0); o += READ_SIZE) offsets.push(o)
    const rest = await Promise.all(offsets.map((o) => page(o)))
    for (const result of rest) {
      if (result.error) return null
      rows.push(...result.data)
    }
    return rows
  },

  /**
   * Every claim first seen on or after `from` (a UTC date), newest first, read in pages, with group names.
   * Returns null if any page fails, so a page never shows part of a list as the whole of it.
   */
  async since(from) {
    const page = (offset, options) =>
      claims(CLAIM_COLUMNS, options)
        .gte('discovered_date', from)
        .order('discovered_date', { ascending: false })
        .order('incident_id', { ascending: false })
        .range(offset, offset + READ_SIZE - 1)
    const first = await page(0, { count: 'exact' })
    if (first.error) return null
    const rows = [...first.data]
    const offsets = []
    for (let o = READ_SIZE; o < (first.count ?? 0); o += READ_SIZE) offsets.push(o)
    for (const result of await Promise.all(offsets.map((o) => page(o)))) {
      if (result.error) return null
      rows.push(...result.data)
    }
    const names = await namesFor(rows.map((row) => row.actor_id))
    return rows.map((row) => shape(row, names))
  },

  /** Claims per day for the last `days` complete days (RansomLook's calendar day), quiet days included as 0. */
  async dailyCounts(days = 30) {
    const rows = await this.datesAndGroups({ from: dateDaysAgo(days), to: dateDaysAgo(0) })
    if (!rows) return null
    const counts = {}
    for (let d = days; d >= 1; d -= 1) counts[dateDaysAgo(d)] = 0
    for (const { discovered_date: date } of rows) {
      if (date in counts) counts[date] += 1
    }
    return Object.entries(counts).map(([date, count]) => ({ date, count }))
  },

  /** Groups with a claim in the last `days` days, busiest first, for the filter. */
  async activeGroups(days = 30) {
    const rows = await this.datesAndGroups({ from: dateDaysAgo(days - 1) })
    if (!rows) return []
    const counts = {}
    for (const { actor_id: id } of rows) if (id) counts[id] = (counts[id] || 0) + 1
    const names = await namesFor(Object.keys(counts))
    return Object.entries(counts)
      .filter(([id]) => names[id])
      .map(([id, count]) => ({ id, name: names[id], claims: count }))
      .sort((a, b) => b.claims - a.claims || a.name.localeCompare(b.name))
  },

  /** The last 7 complete days (RansomLook's calendar day) against the 7 before them, in the shape the trend card reads. */
  async weekOverWeek(windowDays = 7) {
    const count = (from, to) =>
      claims('incident_id', { count: 'exact', head: true })
        .gte('discovered_date', from)
        .lt('discovered_date', to)
        .then(tally)
    const [current, previous] = await Promise.all([
      count(dateDaysAgo(windowDays), dateDaysAgo(0)),
      count(dateDaysAgo(windowDays * 2), dateDaysAgo(windowDays)),
    ])
    const comparable = current !== null && previous !== null && previous > 0
    return {
      currentWeek: { incidents_total: current },
      previousWeek: { incidents_total: previous },
      incidentChange: comparable ? Math.round(((current - previous) / previous) * 100) : null,
      windowDays,
    }
  },
}

export default publicClaims
