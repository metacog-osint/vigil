/**
 * Public Home Module
 *
 * The figures the overview page opens with, from what anyone may read: the daily summary the worker
 * builds (public_summary, 175), the groups whose claims are unusual for them (threat_actors.surge, 179,
 * named from threat_actors_commercial as /api/feed names them) and CISA's newest KEV listings.
 */

import { supabase } from './client'

export const publicHome = {
  /** The latest complete day's claims: { day, claims, groups, top, data_as_of, built_at }, or null. */
  async summary() {
    const { data, error } = await supabase
      .from('public_summary')
      .select('day, built_at, summary')
      .eq('id', 'latest')
      .maybeSingle()
    if (error || !data?.summary) return null
    const s = data.summary
    return {
      day: s.day || data.day,
      claims: s.claims ?? null,
      groups: s.groups ?? null,
      top: s.top || null,
      dataAsOf: s.data_as_of || null,
      builtAt: s.built_at || data.built_at,
    }
  },

  /** Active groups posting more than their own usual (179), busiest first. */
  async surgeGroups() {
    const { data, error } = await supabase
      .from('threat_actors')
      .select(
        'id, surge_claims_7d, surge_days_7d, surge_baseline_mean, surge_new_group, surge_window_end, surge_flagged_at'
      )
      .eq('surge', true)
      .eq('status', 'active')
      .order('surge_claims_7d', { ascending: false })
      .limit(50)
    if (error) return null
    const ids = (data || []).map((row) => row.id)
    const names = {}
    if (ids.length) {
      const { data: rows } = await supabase
        .from('threat_actors_commercial')
        .select('actor_id, name')
        .in('actor_id', ids)
      for (const row of rows || []) names[row.actor_id] = row.name
    }
    // A group with no name the commercial view may show is left out, as the feed leaves it out
    return (data || [])
      .filter((row) => names[row.id])
      .map((row) => ({
        id: row.id,
        name: names[row.id],
        claims7d: row.surge_claims_7d,
        days7d: row.surge_days_7d,
        usualWeek: row.surge_baseline_mean == null ? null : Number(row.surge_baseline_mean),
        newGroup: Boolean(row.surge_new_group),
        windowEnd: row.surge_window_end,
        flaggedAt: row.surge_flagged_at,
      }))
  },

  /** Vulnerabilities CISA added to KEV on or after `from` (a UTC date), newest first. */
  async kevSince(from) {
    const { data, error } = await supabase
      .from('vulnerabilities')
      .select('cve_id, kev_date, epss_score, ransomware_campaign_use, vendor, product')
      .gte('kev_date', from)
      .order('kev_date', { ascending: false })
      .order('cve_id', { ascending: false })
      .limit(100)
    return error ? null : data || []
  },
}
