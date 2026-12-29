/**
 * Supabase Module Barrel Export
 *
 * All modules have been extracted from the monolithic supabase.js file.
 * This barrel export maintains backward compatibility for existing imports.
 *
 * Modules (25 total):
 * - client.js: Supabase client, subscribeToTable
 * - threatActors.js: Threat actor queries
 * - incidents.js: Incident queries
 * - publicClaims.js: RansomLook claims for pages open without an account
 * - iocs.js: IOC queries with enrichment
 * - vulnerabilities.js: CVE/KEV management
 * - techniques.js: MITRE ATT&CK queries
 * - advisories.js: GitHub Security Advisories (GHSA)
 * - watchlists.js: User watchlist management
 * - teams.js: Team collaboration
 * - trendAnalysis.js: Temporal intelligence
 * - correlations.js: Actor-CVE-TTP linking
 * - profiles.js: Group tooling, leak sites and sanctions designations
 * - savedSearches.js: Saved search management
 * - userPreferences.js: User preferences
 * - tags.js: Entity tagging system
 * - alerts.js: CISA alerts
 * - malwareSamples.js: Malware sample queries
 * - syncLog.js: Data sync logging
 * - feedHealth.js: When each source last changed and was last checked
 * - dashboard.js: Dashboard statistics
 * - aiSummaries.js: AI-generated summaries
 * - orgProfile.js: Organization profile
 * - relevance.js: Relevance scoring
 * - dataSources.js: Data source management
 * - unifiedEvents.js: Unified event timeline
 * - notifications.js: User notifications
 * - alertRules.js: User alert rules
 * - threatHunts.js: Threat hunt guides
 * - sharedWatchlists.js: Team watchlists
 * - assets.js: Attack surface monitoring
 * - vendors.js: Third-party vendor risk management
 * - escalationPolicies.js: Alert escalation and on-call schedules
 */

// Core
export { supabase, subscribeToTable } from './client'

// Entity queries
export { threatActors } from './threatActors'
export { incidents } from './incidents'
export { publicHome } from './publicHome'
export { publicClaims, PUBLIC_CLAIMS_PAGE, PUBLIC_CLAIMS_SOURCE } from './publicClaims'
export { iocs, detectIOCType } from './iocs'
export { countries } from './countries'
export { sourceLicences } from './sourceLicences'
export {
  vendorReports,
  VENDOR_SOURCES,
  LINK_VERDICTS,
  ATTRIBUTION_VERDICTS,
  STRENGTH_MEANINGS,
} from './vendorReports'
export {
  attributedActivity,
  ATTRIBUTION_STRENGTHS,
  ATTRIBUTION_STRENGTH_LABELS,
  ATTRIBUTION_STRENGTH_COLORS,
  ATTRIBUTION_SOURCE_LABELS,
  strengthRank,
} from './attributedActivity'
export { vulnerabilities } from './vulnerabilities'
export { techniques } from './techniques'
export { advisories, ECOSYSTEMS } from './advisories'

// User features
export { watchlists } from './watchlists'
export { savedSearches } from './savedSearches'
export { userPreferences } from './userPreferences'
export { tags } from './tags'
export { notifications } from './notifications'
export { alertRules } from './alertRules'

// Analytics & Intelligence
export { trendAnalysis } from './trendAnalysis'
export { correlations } from './correlations'
export { profiles } from './profiles'
export { relevance } from './relevance'
export { dashboard } from './dashboard'
export { landing } from './landing'
export { compare } from './compare'
export { snapshots } from './snapshots'
export { aiSummaries } from './aiSummaries'
export { orgProfile } from './orgProfile'
export { unifiedEvents } from './unifiedEvents'

// Data management
export { alerts } from './alerts'
export { malwareSamples } from './malwareSamples'
export { syncLog } from './syncLog'
export { feedHealth } from './feedHealth'
export { dataSources } from './dataSources'
export { threatHunts } from './threatHunts'

// Team collaboration
export { teams } from './teams'
export { sharedWatchlists } from './sharedWatchlists'

// Escalation & On-call
export {
  escalationPolicies,
  escalationLevels,
  escalationTargets,
  oncallSchedules,
  alertEscalations,
} from './escalationPolicies'

// Attack surface monitoring
export {
  assets,
  assetMatches,
  assetGroups,
  checkAssetsAgainstIOCs,
  runAssetMonitoring,
  ASSET_TYPES,
  ASSET_CATEGORIES,
  CRITICALITY_LEVELS,
  MATCH_TYPES,
  MATCH_STATUSES,
} from './assets'

// Note: Vendor risk management is in src/lib/vendors.js (not in supabase folder)

// Retry utility for resilient API calls
export { withRetry, fetchWithRetry, createRetryable } from '../retry'

// Where the published record disagrees with itself, and who produced each figure
export {
  contestedClaims,
  EVIDENCE_TIERS,
  UNCLASSIFIED_TIER,
  MEASUREMENTS,
  RESOLUTIONS,
  VERIFICATION_STATES,
} from './contestedClaims'
// What victims told a regulator, and what their counts actually count
export { disclosures, DISCLOSURE_SOURCES, COUNT_SCOPES } from './disclosures'
export { upperMidwest, UPPER_MIDWEST, UPPER_MIDWEST_CODES } from './upperMidwest'

// What a regulator told institutions to look for, as opposed to what happened
export { advisoryRegister, ADVISORY_KINDS, ADVISORY_SOURCES } from './advisoryRegister'

// Who is sanctioned, which addresses, and which tracked actors are the same entity
export { sanctions, SANCTIONS_PROGRAMS, SANCTIONS_VERDICTS } from './sanctions'

// Where ransom money went, by family, from a 2024 snapshot - never as one total
export {
  ransomPayments,
  summarise as summariseRansomPayments,
  RANSOM_PAYMENTS_SOURCE,
  RANSOMWHERE_CITATION,
  UNLABELED_FAMILY,
} from './ransomPayments'
