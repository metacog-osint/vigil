/**
 * Which chat service a webhook address belongs to, read from its host. A name
 * elsewhere in the address, such as a path or a longer host, does not count.
 */

const isHost = (host, domain) => host === domain || host.endsWith(`.${domain}`)

/**
 * @param {string} url
 * @returns {'slack'|'discord'|'teams'|null} null for any other address
 */
export function webhookService(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  if (host === 'hooks.slack.com') return 'slack'
  if (
    (isHost(host, 'discord.com') || isHost(host, 'discordapp.com')) &&
    parsed.pathname.startsWith('/api/webhooks')
  ) {
    return 'discord'
  }
  if (isHost(host, 'webhook.office.com')) return 'teams'
  return null
}
