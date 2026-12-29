/**
 * Does Vigil still list a CVE that CISA has removed from its KEV catalogue?
 *
 * After each complete run the cisa-kev job calls reconcile_kev_catalog, which
 * clears the KEV columns on rows CISA no longer lists (migration 180). From
 * 25 November 2026 that call hit the database's statement timeout on every
 * run, and each run was still logged as a success because the catalogue itself
 * had been stored. Two CVEs that CISA removed stayed listed until migration 211.
 *
 * So this looks in both places: at what the last run said about its removal
 * step, and at the two lists themselves. The second does not depend on the job
 * describing its own failure correctly.
 *
 * A CVE CISA removed after Vigil's last read is not a fault. The job reads the
 * catalogue every six hours, so it is listed as waiting until a run has read
 * that version.
 */

/**
 * CISA publishes the same file in its own GitHub repository. cisa.gov sits
 * behind a CDN that sometimes refuses datacentre addresses, so the copy is
 * read when the first cannot be.
 */
export const CATALOGUE_URLS = [
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
]

/** Fewer entries than this is a cut-off file; the same floor as migration 180. */
export const MIN_CATALOGUE = 1000

/** Has the last run read this version of the catalogue, or a later one? */
export function hasRead(run, catalogue) {
  const version = run?.metadata?.result?.reconcile?.catalog_version
  if (version) return version >= catalogue.catalogVersion
  return Date.parse(run?.started_at) >= Date.parse(catalogue.dateReleased)
}

/**
 * `run` is the newest cisa-kev row of sync_log that ran. `listed` is every CVE
 * Vigil flags as KEV. `catalogue` is CISA's file, or null when neither copy
 * could be read, in which case only the run is judged.
 *
 * problems fail the job, notes do not.
 */
export function kevRemovals({ run, listed, catalogue }) {
  const problems = []
  const notes = []

  const reconcile = run?.metadata?.result?.reconcile
  if (!run) {
    problems.push('No cisa-kev run could be found in sync_log.')
  } else if (reconcile?.error) {
    problems.push(
      `The removal step of the last cisa-kev run failed: ${String(reconcile.error).slice(0, 200)}`
    )
  } else if (!reconcile) {
    problems.push('The last cisa-kev run did not reach its removal step.')
  } else if (reconcile.held > 0) {
    problems.push(
      `The last cisa-kev run held ${reconcile.held} unlisted CVEs for review instead of clearing them.`
    )
  }

  if (!catalogue) {
    notes.push("CISA's catalogue could not be read, so the two lists were not compared.")
    return { problems, notes }
  }

  const current = new Set(catalogue.vulnerabilities.map((v) => v.cveID))
  const unlisted = listed.filter((id) => !current.has(id)).sort()
  if (unlisted.length) {
    const text =
      `Vigil lists ${unlisted.length} CVE(s) that CISA's catalogue ${catalogue.catalogVersion} does not: ` +
      unlisted.slice(0, 25).join(', ')
    if (hasRead(run, catalogue)) problems.push(text)
    else notes.push(`${text}. Vigil has not read that version yet.`)
  } else {
    notes.push(`Every CVE Vigil lists is in CISA's catalogue ${catalogue.catalogVersion}.`)
  }
  return { problems, notes }
}

/** The section this adds to the job summary. */
export function kevSummary({ problems, notes }) {
  const list = (items) => items.map((text) => `- ${text}`)
  return [
    '## Removals from the KEV catalogue',
    '',
    ...(problems.length ? ['**Broken in Vigil:**', '', ...list(problems), ''] : []),
    ...(notes.length ? [...list(notes), ''] : []),
  ].join('\n')
}

async function readCatalogue() {
  for (const url of CATALOGUE_URLS) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!response.ok) continue
      const body = await response.json()
      if (body?.vulnerabilities?.length >= MIN_CATALOGUE) return body
    } catch {
      // The next copy, then null: an unreachable CISA is not Vigil's fault.
    }
  }
  return null
}

/** Reads all three with the anon key. Throws when Vigil's own data cannot be read. */
export async function readKevState(url, key) {
  const read = async (path) => {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) throw new Error(`${path.split('?')[0]}: HTTP ${response.status}`)
    return response.json()
  }

  const [run] = await read(
    'sync_log?select=started_at,status,metadata&source=eq.cisa-kev' +
      '&status=in.(success,error)&order=completed_at.desc&limit=1'
  )

  // PostgREST returns at most 1,000 rows a request, whatever limit asks for.
  // eq.true, because `is_kev is true` cannot use the KEV index: Postgres then
  // reads the whole table and passes the public role's 3-second limit.
  const listed = []
  const page = 1000
  for (let offset = 0; ; offset += page) {
    const rows = await read(
      'vulnerabilities?select=cve_id&or=(is_kev.eq.true,kev_date.not.is.null)' +
        `&order=cve_id&limit=${page}&offset=${offset}`
    )
    listed.push(...rows.map((r) => r.cve_id))
    if (rows.length < page) break
  }

  return { run, listed, catalogue: await readCatalogue() }
}
