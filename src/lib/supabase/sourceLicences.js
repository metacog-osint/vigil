/**
 * What each source permits.
 *
 * Two of Vigil's sources are NonCommercial. ransomware.live supplies every
 * group profile and 11,256 victim countries; ETDA supplies 186 actor origin
 * countries. Vigil is non-commercial, so it may use both.
 *
 * That used to live in a markdown table and in people's heads. It lives in
 * `source_licences` now (migration 136), so a query can say what each
 * licence allows.
 *
 * `actor_origins_commercial` holds the same actors, with the origin blanked
 * wherever the source that supplied it is not cleared for commercial use. The
 * public feed reads it, because anyone may reuse what the feed returns.
 */

import { supabase } from './client'

export const sourceLicences = {
  /** Every registered source and its terms, most restrictive first. */
  async getAll() {
    return supabase
      .from('source_licences')
      .select('*')
      .order('commercial_use', { ascending: true })
      .order('source_id')
  },

  /**
   * The sources that are not cleared for commercial use.
   *
   * Includes sources whose licence has never been read: `checked_on` null
   * means nobody has looked, and an unchecked licence is not a permissive one.
   */
  async getNonCommercial() {
    return supabase
      .from('source_licences')
      .select('source_id, display_name, licence, licence_url, checked_on, notes')
      .eq('commercial_use', false)
      .order('source_id')
  },

  /**
   * How much attribution the commercial-use views leave out, counted rather than estimated.
   *
   * Returns `{ total, cleared, withheld }` for actor origin countries. On
   * 21 September that was 669 held, 483 cleared, 186 withheld - the 186 being
   * exactly what ETDA added.
   */
  async getCommercialImpact() {
    const { data, error } = await supabase
      .from('actor_origins_commercial')
      .select('origin_country, origin_withheld_for_licence')

    if (error) return { data: null, error }

    const rows = data || []
    const withheld = rows.filter((r) => r.origin_withheld_for_licence).length
    const cleared = rows.filter((r) => r.origin_country).length

    return {
      data: { total: cleared + withheld, cleared, withheld },
      error: null,
    }
  },
}

/**
 * What a source's licence says about commercial use, as the Sources page shows
 * it. A licence nobody has read is never shown as allowed without saying so:
 * an unread licence is not a permissive one (migration 136).
 */
export function commercialUseStatus(row) {
  const read = Boolean(row?.checked_on)
  if (row?.commercial_use) {
    return read
      ? { label: 'Allowed', tone: 'allowed' }
      : { label: 'Allowed, terms not re-read', tone: 'unread' }
  }
  return read
    ? { label: 'Not allowed', tone: 'not-allowed' }
    : { label: 'Not yet read', tone: 'unread' }
}

export default sourceLicences
