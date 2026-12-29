/**
 * When each source last changed, and when Vigil last checked it.
 *
 * Some sources change rarely: the Treasury list can go more than a week without
 * a new edition, and the Ransomwhere archive has had none since 2024. A reader
 * who sees only an old date cannot tell a quiet source from a broken feed, so
 * the pages show both dates. feed_health (migration 214) holds them.
 */

import { supabase } from './client'

export const feedHealth = {
  /**
   * `{ [feedId]: { changedAt, publishedOn, checkedAt } }`, for the sources that
   * date their own file. changedAt is a time and publishedOn is a plain day
   * (YYYY-MM-DD), and each source has one or the other. A source whose last
   * check is overdue is left out: "checked" beside an old time would reassure
   * the reader about a feed that has stopped.
   */
  async getSourceDates() {
    const { data, error } = await supabase
      .from('feed_health')
      .select('feed_id, state, last_success_at, source_last_modified, snapshot_published')
      .or('source_last_modified.not.is.null,snapshot_published.not.is.null')

    if (error) return { data: null, error }

    return {
      data: Object.fromEntries(
        (data ?? [])
          .filter((row) => row.last_success_at && ['fresh', 'late'].includes(row.state))
          .map((row) => [
            row.feed_id,
            {
              changedAt: row.source_last_modified ?? null,
              publishedOn: row.source_last_modified ? null : (row.snapshot_published ?? null),
              checkedAt: row.last_success_at,
            },
          ])
      ),
      error: null,
    }
  },
}
