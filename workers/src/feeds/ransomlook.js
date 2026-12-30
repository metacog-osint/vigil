/**
 * Ransomlook Ransomware Incidents Ingestion
 * Cloudflare Worker version
 */

import { inferSector } from '../lib/victimSector.js'

const RANSOMLOOK_API = 'https://www.ransomlook.io/api/recent'
const SOURCE_TIMEOUT_MS = 30_000

// RansomLook dates a post by when the group published it, and adds a group's older posts when it
// starts to follow that group, days or weeks later. The recent list holds the latest 100 posts by
// that date, so those additions never appear in it: 36 of the 139 posts added that way between
// 27 Sep and 29 Dec 2026 were never stored under their date. The run in this UTC hour therefore
// reads every post of the last LATE_WINDOW_DAYS days, the longest window the site shows.
export const LATE_READ_HOUR_UTC = 4
export const LATE_WINDOW_DAYS = 90
const RANSOMLOOK_WINDOW_API = `https://www.ransomlook.io/api/last/${LATE_WINDOW_DAYS}`
const WINDOW_TIMEOUT_MS = 60_000
// A post stored this many days after its date was added late, not found by the hourly read.
const LATE_AFTER_DAYS = 3

// Leak-site titles are written by the groups. Longer ones are cut, so one post
// cannot fill a request or a page.
export const MAX_TITLE_LENGTH = 300

// One group posting the same victim again within this many days is one claim.
export const REPOST_WINDOW_DAYS = 30
const DAY_MS = 86_400_000

async function fetchPosts(url, timeoutMs) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Vigil-ThreatIntel/1.0' },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`)
  }
  const posts = await response.json()
  if (!Array.isArray(posts)) throw new Error('RansomLook returned something other than a list of posts')
  return posts
}

/**
 * The posts one run reads: the recent list, and once a day the whole window. If the window
 * cannot be read the run still reads the recent list, and says so in `windowError`.
 */
export async function readPosts(now = new Date()) {
  let windowError = null
  if (now.getUTCHours() === LATE_READ_HOUR_UTC) {
    try {
      return { posts: await fetchPosts(RANSOMLOOK_WINDOW_API, WINDOW_TIMEOUT_MS), windowDays: LATE_WINDOW_DAYS, windowError }
    } catch (error) {
      windowError = error.message
      console.error('Ransomlook 90-day read failed, reading the recent list:', windowError)
    }
  }
  return { posts: await fetchPosts(RANSOMLOOK_API, SOURCE_TIMEOUT_MS), windowDays: null, windowError }
}

// The registry calls every feed as (db, env), so the clock, which only tests set, comes third.
export async function ingestRansomlook(supabase, _env, now = new Date()) {
  console.log('Starting Ransomlook ingestion...')

  let added = 0
  let skipped = 0
  let failed = 0
  let lastError = null
  let read = null
  let lateAdded = 0

  try {
    // Fetch recent ransomware posts
    read = await readPosts(now)
    const { posts } = read
    console.log(`Fetched ${posts.length} ransomware posts`)

    // Get or create threat actors
    const actorNames = [
      ...new Set(posts.map((p) => p?.group_name).filter((n) => typeof n === 'string' && n.trim())),
    ]
    const actorMap = await ensureActors(supabase, actorNames)
    console.log(`Actor map has ${Object.keys(actorMap).length} actors`)

    // Build candidate records, dropping repeats within this response
    const records = dropRepeats(
      posts
        .filter((p) => p && typeof p === 'object')
        .map((post) => toIncident(post, actorMap))
        // A post with no title never counts as a repeat, so reading the window every day would
        // store it every day. The hourly read has it already.
        .filter((r) => !read.windowDays || !isPlaceholder(r))
    )

    // Skip incidents already stored (from any source): the same group and the same
    // victim (victimKey) within REPOST_WINDOW_DAYS. The feed returns the same recent
    // posts every hour, and groups re-post victims, so without this each re-post
    // counted as a new claim.
    const existing = await fetchExisting(supabase, records)
    const newRecords = records.filter((r) => !isRepeat(r, existing))
    skipped = records.length - newRecords.length

    const batchSize = 250 // see cisa-kev.js on batch size and subrequests
    for (let i = 0; i < newRecords.length; i += batchSize) {
      const batch = newRecords.slice(i, i + batchSize)
      const { error } = await supabase.from('incidents').insert(batch)

      if (error) {
        console.error(`Batch error:`, JSON.stringify(error))
        console.error(`First record:`, JSON.stringify(batch[0]))
        lastError = error
        failed += batch.length
      } else {
        added += batch.length
        lateAdded += batch.filter((r) => isLate(r, now)).length
      }
    }

    // Trends and data-quality checks run once per hourly job (see index.js)
  } catch (error) {
    console.error('Ransomlook ingestion error:', error.message)
    return { success: false, error: error.message }
  }

  console.log(`Ransomlook complete: ${added} added, ${skipped} already stored, ${failed} failed`)

  return {
    success: true,
    source: 'ransomlook',
    added,
    skipped,
    failed,
    partial: failed > 0 && added > 0,
    lastError: lastError ? lastError.message : null,
    ...(read.windowDays ? { window_days: read.windowDays, late_added: lateAdded } : {}),
    ...(read.windowError ? { window_error: read.windowError } : {}),
  }
}

function isLate(record, now) {
  return now.getTime() - Date.parse(`${record.discovered_date}T00:00:00Z`) > LATE_AFTER_DAYS * DAY_MS
}

// One formatter for every post: building one takes far longer than using it, and the 90-day read
// holds about 5,000 posts.
const PARIS_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit'
})

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/

/**
 * RansomLook's `discovered` carries no zone, and its times run in Central European time
 * (CET, CEST in summer): a post stamped 17:26 was stored while the UTC clock read 17:20.
 * Read it as Europe/Paris and return the UTC instant as ISO text, or null when the field
 * is not a date and time. Same rule as migration 203's backfill.
 */
export function parisToUtc(local) {
  const m = LOCAL_TIME.exec(local || '')
  if (!m) return null
  const [y, mo, d, h, mi, se] = m.slice(1).map((x) => Number(x || 0))
  if (!isRealDate(y, mo, d) || h > 23 || mi > 59 || se > 59) return null
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, se)
  // Paris's offset at that instant, found by formatting it there; twice, so a time near
  // a clock change takes the offset in force at the result, not at the first guess.
  const offset = (t) => {
    const parts = Object.fromEntries(PARIS_CLOCK.formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    const shown = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
    return shown - Math.floor(t / 1000) * 1000
  }
  let t = asUtc - offset(asUtc)
  t = asUtc - offset(t)
  return new Date(t).toISOString()
}

/** True when y-mo-d is a day on the calendar (no 30 February, no month 13). */
function isRealDate(y, mo, d) {
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

/**
 * RansomLook's calendar day ("2026-01-16 21:44:10.064656" -> "2026-01-16"), or null
 * when it is not a real date, is before 2000 or more than two days ahead. One bad
 * date used to fail the whole batch of 250 rows it was sent in.
 */
export function discoveredDay(discovered, now = Date.now()) {
  if (typeof discovered !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]|$)/.exec(discovered)
  if (!m) return null
  const [y, mo, d] = m.slice(1).map(Number)
  if (y < 2000 || !isRealDate(y, mo, d)) return null
  if (Date.UTC(y, mo - 1, d) > now + 2 * DAY_MS) return null
  return `${m[1]}-${m[2]}-${m[3]}`
}

/** The post's title as text: spaces collapsed, cut at MAX_TITLE_LENGTH, or null. */
export function cleanTitle(title) {
  if (typeof title !== 'string') return null
  const text = title.replace(/\s+/g, ' ').trim()
  return text ? text.slice(0, MAX_TITLE_LENGTH) : null
}

/**
 * Same rule as the database's victim_key() (migration 129): lower case, letters and
 * digits only, so "TOWILL 🇺🇸" and "Towill" match. A name with no Latin letters or
 * digits keeps its lower-cased text, so two such names never match by accident.
 */
export function victimKey(name) {
  const lower = String(name || '').toLowerCase()
  return lower.replace(/[^a-z0-9]/g, '') || lower.replace(/\s+/g, ' ').trim()
}

export function toIncident(post, actorMap) {
  const incidentDate = discoveredDay(post.discovered)
  const discovered = typeof post.discovered === 'string' ? post.discovered : null
  const title = cleanTitle(post.post_title)

  return {
    victim_name: title || 'Unknown victim',
    actor_id: actorMap[post.group_name] || null,
    source: 'ransomlook',
    incident_date: incidentDate,
    discovered_date: incidentDate || new Date().toISOString().split('T')[0],
    // RansomLook's own time as given, and as UTC (migration 203). discovered_date stays
    // RansomLook's calendar day: it is this feed's de-duplication key.
    discovered_local: discovered,
    discovered_at: incidentDate ? parisToUtc(discovered) : null,
    victim_sector: inferSector(title || ''),
    status: 'claimed',
    // The whole post as RansomLook returned it (retention rule, 18 Nov 2026): the
    // description used to be cut at 1,000 characters and any other field dropped.
    // The named keys stay, so readers of raw_data.group_name and the rest still work.
    raw_data: {
      ...post,
      post_title: post.post_title,
      link: post.link,
      group_name: post.group_name,
      description: post.description || null,
      screen: post.screen,
    },
  }
}

const PLACEHOLDER_KEY = 'unknownvictim'

/**
 * The text a claim is matched on. A masked title (it has a "*") or one whose letters
 * and digits come to fewer than 4 characters is matched on its own text, lower case
 * with spaces collapsed: stripping it would turn "mam*******" and "mam********", or
 * "H*" and "H**", into one key although they are different victims.
 */
function matchText(name) {
  const key = victimKey(name)
  if (String(name || '').includes('*') || key.length < 4) {
    return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim()
  }
  return key
}

function claimKey(record) {
  return `${record.actor_id || ''}|${matchText(record.victim_name)}`
}

/** "Unknown victim" stands for a post with no title: two of them are never one claim. */
function isPlaceholder(record) {
  return victimKey(record.victim_name) === PLACEHOLDER_KEY
}

function daysApart(a, b) {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS
}

/** Index of stored or kept claims: claim key -> the days it was seen. */
function addSeen(index, record) {
  const key = claimKey(record)
  if (!index.has(key)) index.set(key, [])
  index.get(key).push(record.discovered_date)
}

/** True when the same group already has this victim within REPOST_WINDOW_DAYS. */
export function isRepeat(record, index) {
  if (isPlaceholder(record)) return false
  const days = index.get(claimKey(record))
  return !!days && days.some((d) => daysApart(d, record.discovered_date) <= REPOST_WINDOW_DAYS)
}

/** Drops posts that repeat an earlier one in the same response (oldest kept). */
export function dropRepeats(records) {
  const kept = []
  const index = new Map()
  const ordered = [...records].sort((a, b) => a.discovered_date.localeCompare(b.discovered_date))
  for (const record of ordered) {
    if (isRepeat(record, index)) continue
    addSeen(index, record)
    kept.push(record)
  }
  return kept
}

// Quote values for a PostgREST in.() filter
function inList(values) {
  const quoted = values.map((v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
  return encodeURIComponent(`(${quoted.join(',')})`)
}

/**
 * Stored claims that could repeat these records: for groups, every claim by the same
 * group from REPOST_WINDOW_DAYS before the oldest record on (looked up by group, so
 * a spelling or case difference in the name still matches); for posts with no group,
 * the same victim name.
 */
export async function fetchExisting(supabase, records) {
  const index = new Map()
  if (records.length === 0) return index

  const oldest = records.map((r) => r.discovered_date).sort()[0]
  const since = new Date(Date.parse(`${oldest}T00:00:00Z`) - REPOST_WINDOW_DAYS * DAY_MS)
    .toISOString()
    .slice(0, 10)
  const cols = 'actor_id,victim_name,discovered_date'

  const actorIds = [...new Set(records.map((r) => r.actor_id).filter(Boolean))]
  for (let i = 0; i < actorIds.length; i += 10) {
    const chunk = actorIds.slice(i, i + 10)
    const { data, error } = await supabase
      .from('incidents')
      .select(cols, `actor_id=in.${inList(chunk)}&discovered_date=gte.${since}`)
    if (error) throw new Error(`Dedup lookup failed: ${error.message}`)
    for (const row of data) if (row.victim_name && row.discovered_date) addSeen(index, row)
  }

  const names = [...new Set(records.filter((r) => !r.actor_id).map((r) => r.victim_name))]
  for (let i = 0; i < names.length; i += 20) {
    const { data, error } = await supabase
      .from('incidents')
      .select(cols, `actor_id=is.null&victim_name=in.${inList(names.slice(i, i + 20))}&discovered_date=gte.${since}`)
    if (error) throw new Error(`Dedup lookup failed: ${error.message}`)
    for (const row of data) if (row.victim_name && row.discovered_date) addSeen(index, row)
  }

  return index
}

async function ensureActors(supabase, actorNames) {
  // upsert_actors (migration 079) resolves each group name to its canonical actor:
  // same normalised name, or a spelling merged away earlier (e.g. 'thegentlemen' ->
  // 'The Gentlemen'). Unknown groups are created. Returns [{name, id}].
  const actorMap = {}
  const names = actorNames.filter(Boolean)

  for (let i = 0; i < names.length; i += 50) {
    const records = names.slice(i, i + 50).map((name) => ({
      name,
      actor_type: 'ransomware',
      status: 'active',
      source: 'ransomlook',
      first_seen: new Date().toISOString().split('T')[0],
    }))
    const { data, error } = await supabase.rpc('upsert_actors', { p_actors: records })
    if (error) throw new Error(`upsert_actors failed: ${error.message}`)
    for (const row of data || []) {
      if (row.id) actorMap[row.name] = row.id
    }
  }

  return actorMap
}
