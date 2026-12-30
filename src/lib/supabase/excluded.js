// iocs rows with excluded_reason set are kept in the table and left out of what
// readers see (migration 202). The rows are dropped after the read: the column is
// not indexed, and a filter in the query would slow the large table.
import { supabase } from './client'

export const dropExcluded = (rows) => (rows || []).filter((row) => !row.excluded_reason)

export const withoutExcluded = (result) =>
  result.data ? { ...result, data: dropExcluded(result.data) } : result

// For results that do not carry the column, such as the search_iocs function
export async function dropExcludedById(rows) {
  if (!rows?.length) return rows || []
  try {
    const ids = rows.map((row) => row.id)
    const { data, error } = await supabase
      .from('iocs')
      .select('id')
      .in('id', ids)
      .not('excluded_reason', 'is', null)
    if (error || !data?.length) return rows
    const hidden = new Set(data.map((row) => row.id))
    return rows.filter((row) => !hidden.has(row.id))
  } catch (err) {
    // A failed check leaves the search results as they are
    console.error('Excluded rows check failed:', err)
    return rows
  }
}
