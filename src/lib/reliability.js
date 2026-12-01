/**
 * How far an item is checked, in plain words.
 *
 * Each label comes from a field the row already carries, never from a guess:
 * - a ransomware incident is a post on the group's own leak site, so it is an
 *   unverified claim whatever its status column says (every feed writes
 *   `claimed`; nothing in Vigil checks a claim against the victim);
 * - a vulnerability with a `kev_date` is in CISA's Known Exploited
 *   Vulnerabilities catalog, CISA's own statement that it has seen it exploited;
 * - an alert row or a GitHub advisory is the publisher's own advisory;
 * - an indicator or malware sample is what the named feed reported;
 * - a breach from Have I Been Pwned carries that service's own `is_verified` flag.
 * Anything else gets no label: `reliabilityFor` returns null.
 */

const FEED_NAMES = {
  threatfox: 'ThreatFox',
  urlhaus: 'URLhaus',
  malwarebazaar: 'MalwareBazaar',
  feodo: 'Feodo Tracker',
  pulsedive: 'Pulsedive',
  phishtank: 'PhishTank',
  inquest: 'InQuest',
  triage: 'Triage',
  anyrun: 'ANY.RUN',
  alienvault_otx: 'AlienVault OTX',
  tor_project: 'Tor Project',
  censys: 'Censys',
  cisa: 'CISA',
  'cisa-ics': 'CISA',
  'ncsc-uk': 'NCSC UK',
  github_ghsa: 'GitHub',
  hibp: 'Have I Been Pwned',
}

/** The feed's own name for a source id, or the id as given. */
export function feedName(source) {
  if (!source) return null
  return FEED_NAMES[String(source).toLowerCase()] || String(source)
}

const TONES = {
  claim: 'bg-orange-900/30 text-orange-300 border-orange-800/60',
  confirmed: 'bg-red-900/30 text-red-300 border-red-800/60',
  official: 'bg-cyan-900/30 text-cyan-300 border-cyan-800/60',
  reported: 'bg-gray-800/60 text-gray-300 border-gray-700',
}

/**
 * The plain reliability label for one row.
 *
 * @param {'incident'|'vulnerability'|'alert'|'advisory'|'ioc'|'malware'|'breach'} kind
 * @param {object} row the row as the database returns it
 * @returns {{label: string, hint: string, tone: string} | null}
 */
export function reliabilityFor(kind, row) {
  if (!row) return null
  switch (kind) {
    case 'incident':
      return {
        label: 'Unverified claim (posted by the group)',
        hint: `Claimed: the group named this victim on its own leak site${
          row.status ? ` (recorded status: ${row.status})` : ''
        }. Not confirmed with the victim.`,
        tone: TONES.claim,
      }
    case 'vulnerability':
      if (!row.kev_date) return null
      return {
        label: 'Confirmed exploited (CISA)',
        hint: "In CISA's Known Exploited Vulnerabilities (KEV) catalog: CISA has evidence that attackers use it.",
        tone: TONES.confirmed,
      }
    case 'alert': {
      const publisher = feedName(row.source)
      return {
        label: 'Official advisory',
        hint: publisher ? `Published by ${publisher}` : 'Published by the issuing agency',
        tone: TONES.official,
      }
    }
    case 'advisory':
      if (row.source && row.source !== 'github_ghsa') return null
      return {
        label: 'Official advisory',
        hint: 'Reviewed entry in the GitHub Advisory Database',
        tone: TONES.official,
      }
    case 'ioc':
    case 'malware': {
      const feed = feedName(row.source) || (kind === 'malware' ? 'MalwareBazaar' : null)
      if (!feed) return null
      return {
        label: `Reported by ${feed}`,
        hint: `Reported: ${feed} lists this ${kind === 'ioc' ? 'indicator' : 'sample'} as malicious; Vigil has not checked it.`,
        tone: TONES.reported,
      }
    }
    case 'breach':
      if (row.source && row.source !== 'hibp') return null
      if (typeof row.is_verified !== 'boolean') return null
      return row.is_verified
        ? {
            label: 'Verified breach (Have I Been Pwned)',
            hint: 'Have I Been Pwned marks this breach as verified',
            tone: TONES.confirmed,
          }
        : {
            label: 'Unverified breach (Have I Been Pwned)',
            hint: 'Have I Been Pwned has not verified this breach',
            tone: TONES.claim,
          }
    default:
      return null
  }
}

/** The reliability kind for a unified timeline event. */
export function eventReliabilityKind(eventType) {
  return (
    {
      ransomware: 'incident',
      vulnerability: 'vulnerability',
      alert: 'alert',
      ioc: 'ioc',
      malware: 'malware',
      breach: 'breach',
    }[eventType] || null
  )
}
