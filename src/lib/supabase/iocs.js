/**
 * IOCs (Indicators of Compromise) Module
 * Database queries for IOC management and enrichment
 */

import { supabase } from './client'
import { dropExcluded, dropExcludedById, withoutExcluded } from './excluded'

/**
 * Detect the type of IOC based on value pattern
 * @param {string} value - IOC value to analyze
 * @returns {string} IOC type
 */
export function detectIOCType(value) {
  if (!value) return 'unknown'

  // CVE pattern
  if (/^CVE-\d{4}-\d+$/i.test(value)) return 'cve'

  // IPv4
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return 'ip'

  // IPv6
  if (/^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/.test(value)) return 'ip'

  // SHA256
  if (/^[a-fA-F0-9]{64}$/.test(value)) return 'hash_sha256'

  // SHA1
  if (/^[a-fA-F0-9]{40}$/.test(value)) return 'hash_sha1'

  // MD5
  if (/^[a-fA-F0-9]{32}$/.test(value)) return 'hash_md5'

  // URL
  if (/^https?:\/\//i.test(value)) return 'url'

  // Domain (simple check)
  if (/^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.[a-zA-Z]{2,}$/.test(value)) return 'domain'

  // Email
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'email'

  return 'unknown'
}

export const iocs = {
  async getAll(options = {}) {
    const { limit = 100, offset = 0, type = '', search = '', confidence = '' } = options

    let query = supabase
      .from('iocs')
      .select(
        `
        *,
        threat_actor:threat_actors!iocs_actor_id_fkey(id, name)
      `,
        { count: 'exact' }
      )
      .order('last_seen_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (type) {
      query = query.eq('type', type)
    }

    if (search) {
      query = query.ilike('value', `%${search}%`)
    }

    if (confidence) {
      query = query.eq('confidence', confidence)
    }

    return withoutExcluded(await query)
  },

  /**
   * Substring search across 568k indicators.
   *
   * Runs through the search_iocs function (migration 090) rather than a PostgREST
   * filter: the equivalent `ilike` query made the planner walk the last_seen_at
   * index and discard 560k rows, which took 28s and failed outright for anonymous
   * users on a 3s timeout. The function fences the ordering and returns the
   * indicator's linked groups and any OFAC designation in the same round trip.
   */
  async search(value, type = null, country = null) {
    const { data, error } = await supabase.rpc('search_iocs', {
      p_value: value || '',
      p_type: type || null,
      p_limit: 100,
      // A country on its own is a valid search: "what is hosted in RU" is the
      // question the located indicators exist to answer (migration 114).
      p_country: country || null,
    })

    if (error) return { data: null, error }

    return {
      data: (await dropExcludedById(data)).map((row) => ({
        ...row,
        // Shape kept for callers that read ioc.threat_actor
        threat_actor: row.actor_names?.length ? { name: row.actor_names[0] } : null,
      })),
      error: null,
    }
  },

  async getByActor(actorId, limit = 50) {
    const query = supabase
      .from('iocs')
      .select('*')
      .eq('actor_id', actorId)
      .order('last_seen_at', { ascending: false })
      .limit(limit)

    return withoutExcluded(await query)
  },

  async getRecent(limit = 100) {
    const query = supabase
      .from('iocs')
      .select(
        `
        *,
        threat_actor:threat_actors!iocs_actor_id_fkey(id, name)
      `
      )
      .order('created_at', { ascending: false })
      .limit(limit)

    return withoutExcluded(await query)
  },

  /**
   * The indicators seen most recently, for the page open without an account.
   * Ordered on the indexed last_seen_at and without the actor embed (no feed
   * sets iocs.actor_id): getRecent's query runs past the 3 s limit anonymous
   * requests have, and fails.
   */
  async getRecentlySeen(limit = 50) {
    const query = supabase
      .from('iocs')
      .select('*')
      .not('last_seen_at', 'is', null)
      .order('last_seen_at', { ascending: false })
      .limit(limit)

    return withoutExcluded(await query)
  },

  async quickLookup(value) {
    const type = detectIOCType(value)

    const promises = [
      supabase
        .from('iocs')
        .select(
          `
          *,
          threat_actor:threat_actors!iocs_actor_id_fkey(id, name, trend_status)
        `
        )
        .or(`value.eq.${value},value.ilike.%${value}%`)
        .order('last_seen_at', { ascending: false })
        .limit(10),

      supabase
        .from('malware_samples')
        .select('*')
        .or(`sha256.eq.${value},md5.eq.${value},sha1.eq.${value}`)
        .limit(5),
    ]

    if (/^CVE-\d{4}-\d+$/i.test(value)) {
      promises.push(supabase.from('vulnerabilities').select('*').ilike('cve_id', value).limit(1))
    }

    const results = await Promise.all(promises)
    const matched = dropExcluded(results[0].data)

    return {
      iocs: matched,
      malware: results[1].data || [],
      vulnerabilities: results[2]?.data || [],
      type,
      found: matched.length > 0 || results[1].data?.length > 0 || results[2]?.data?.length > 0,
    }
  },

  getEnrichmentLinks(value, type) {
    const links = []

    switch (type) {
      case 'ip':
        links.push(
          {
            name: 'VirusTotal',
            url: `https://www.virustotal.com/gui/ip-address/${value}`,
            icon: 'virustotal',
          },
          { name: 'Shodan', url: `https://www.shodan.io/host/${value}`, icon: 'shodan' },
          { name: 'AbuseIPDB', url: `https://www.abuseipdb.com/check/${value}`, icon: 'abuseipdb' },
          { name: 'Censys', url: `https://search.censys.io/hosts/${value}`, icon: 'censys' }
        )
        break
      case 'hash_sha256':
      case 'hash_md5':
      case 'hash_sha1':
      case 'hash':
        links.push(
          {
            name: 'VirusTotal',
            url: `https://www.virustotal.com/gui/file/${value}`,
            icon: 'virustotal',
          },
          {
            name: 'MalwareBazaar',
            url: `https://bazaar.abuse.ch/browse.php?search=${value}`,
            icon: 'malwarebazaar',
          },
          {
            name: 'Hybrid Analysis',
            url: `https://www.hybrid-analysis.com/search?query=${value}`,
            icon: 'hybrid',
          }
        )
        break
      case 'domain':
        links.push(
          {
            name: 'VirusTotal',
            url: `https://www.virustotal.com/gui/domain/${value}`,
            icon: 'virustotal',
          },
          {
            name: 'URLhaus',
            url: `https://urlhaus.abuse.ch/browse.php?search=${value}`,
            icon: 'urlhaus',
          },
          {
            name: 'Shodan',
            url: `https://www.shodan.io/search?query=hostname%3A${value}`,
            icon: 'shodan',
          }
        )
        break
      case 'url': {
        const encoded = encodeURIComponent(value)
        links.push(
          {
            name: 'VirusTotal',
            url: `https://www.virustotal.com/gui/url/${encoded}`,
            icon: 'virustotal',
          },
          {
            name: 'URLhaus',
            url: `https://urlhaus.abuse.ch/browse.php?search=${encoded}`,
            icon: 'urlhaus',
          }
        )
        break
      }
      case 'cve':
        links.push(
          { name: 'NVD', url: `https://nvd.nist.gov/vuln/detail/${value}`, icon: 'nvd' },
          {
            name: 'CISA KEV',
            url: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog`,
            icon: 'cisa',
          },
          { name: 'CVE.org', url: `https://www.cve.org/CVERecord?id=${value}`, icon: 'cve' },
          {
            name: 'Exploit-DB',
            url: `https://www.exploit-db.com/search?cve=${value}`,
            icon: 'exploitdb',
          }
        )
        break
      default:
        links.push({
          name: 'VirusTotal',
          url: `https://www.virustotal.com/gui/search/${encodeURIComponent(value)}`,
          icon: 'virustotal',
        })
    }

    return links
  },
}

export default iocs
