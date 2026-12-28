/**
 * CISA Known Exploited Vulnerabilities (KEV) Ingestion
 * Cloudflare Worker version
 */

import { createInsertTally } from '../lib/inserts.js'

const CISA_KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'

export async function ingestCISAKEV(supabase) {
  console.log('Starting CISA KEV ingestion...')

  let updated = 0
  const inserts = createInsertTally()
  let failed = 0
  let reconcile = null

  try {
    // Fetch KEV catalog
    const response = await fetch(CISA_KEV_URL, {
      headers: { 'User-Agent': 'Vigil-ThreatIntel/1.0' }
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const data = await response.json()
    const vulnerabilities = data.vulnerabilities || []

    console.log(`Fetched ${vulnerabilities.length} KEV entries`)

    // Batch size is a subrequest decision, not a throughput one. The catalogue is
    // ~1,400 entries; at 50 per batch that is 28 of the invocation's 50 subrequests
    // spent on one feed, which is what left no room for the run to record itself.
    const batchSize = 250
    for (let i = 0; i < vulnerabilities.length; i += batchSize) {
      const batch = vulnerabilities.slice(i, i + batchSize)

      const records = batch.map(vuln => ({
        cve_id: vuln.cveID,
        description: vuln.shortDescription,
        affected_vendors: vuln.vendorProject ? [vuln.vendorProject] : [],
        affected_products: vuln.product ? [vuln.product] : [],
        kev_date: vuln.dateAdded || null,
        kev_due_date: vuln.dueDate || null,
        ransomware_campaign_use: vuln.knownRansomwareCampaignUse === 'Known',
        exploited_in_wild: true,
        source: 'cisa-kev',
        metadata: {
          title: vuln.vulnerabilityName,
          required_action: vuln.requiredAction,
          notes: vuln.notes,
          cwe: vuln.cweID
        }
      }))

      const { error, inserted } = await supabase
        .from('vulnerabilities')
        .upsert(records, { onConflict: 'cve_id', countInserted: true })

      if (error) {
        console.error(`Batch error: ${error.message}`)
        failed += batch.length
      } else {
        updated += batch.length - inserts.record(inserted)
      }
    }

    // An entry CISA removes would otherwise stay KEV in Vigil for good: this
    // job only upserts, and sync_kev_columns (102) only sets is_kev true.
    // Only after a complete run, so a failed batch cannot unflag anything;
    // the function itself refuses a short list and holds a large one (180).
    if (failed === 0) {
      reconcile = await reconcileCatalog(supabase, vulnerabilities, data.catalogVersion)
    }

  } catch (error) {
    console.error('CISA KEV ingestion error:', error.message)
    return { success: false, error: error.message }
  }

  console.log(`CISA KEV complete: ${updated} updated, ${failed} failed`)

  return {
    // A failed removal step fails the run (28 Dec 2026). It used to be noted in
    // the result of a run logged as a success, and nobody saw it for 33 days.
    // The counts stand: the catalogue was stored. The job stays due, so the
    // next tick tries again.
    success: !reconcile?.error,
    ...(reconcile?.error ? { error: `KEV removal step failed: ${reconcile.error}` } : {}),
    source: 'cisa-kev',
    added: inserts.added,
    updated,
    failed,
    reconcile
  }
}

export async function reconcileCatalog(supabase, vulnerabilities, catalogVersion) {
  const ids = vulnerabilities.map(v => v.cveID).filter(Boolean)
  const { data, error } = await supabase.rpc('reconcile_kev_catalog', {
    p_cve_ids: ids,
    p_catalog_version: catalogVersion || null
  })
  if (error) {
    // Returned, not thrown, so the run's row keeps the counts of what it stored.
    console.error(`KEV reconcile error: ${error.message}`)
    return { error: error.message }
  }
  if (data?.cleared) console.log(`KEV reconcile: cleared ${data.cleared} unlisted rows`)
  if (data?.held) console.warn(`KEV reconcile: held ${data.held} unlisted rows for review`)
  return data
}

function mapSeverity(vuln) {
  // CISA KEV doesn't include CVSS, so we infer from ransomware use
  if (vuln.knownRansomwareCampaignUse === 'Known') return 'critical'
  return 'high' // All KEV entries are high severity by definition
}
