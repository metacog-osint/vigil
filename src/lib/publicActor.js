/**
 * A group as it is shown without an account.
 *
 * Ransomware.live allows showing its data for non-commercial use but not
 * serving it again, so what comes from it is left out. The database fills
 * `ttps` from its technique lists for any group it covers (migration 087), so
 * the list goes for every group; a group it alone describes keeps its name,
 * type, dates and counts. The view a signed-out page reads (217) already leaves
 * this out; the demo and a page still open from before it do not use the view.
 */
export function publicActor(actor) {
  if (!actor) return actor
  const shown = { ...actor, ttps: [] }
  if (/ransomware[._-]?live/i.test(actor.source || '')) {
    shown.aliases = []
    shown.description = null
    shown.ai_summary = null
    shown.target_sectors = []
    shown.target_countries = []
  }
  return shown
}
