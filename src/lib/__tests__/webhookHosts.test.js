import { describe, expect, it } from 'vitest'
import { webhookService } from '../webhookHosts'

describe('webhookService', () => {
  it.each([
    ['https://hooks.slack.com/services/T0/B0/x', 'slack'],
    ['https://discord.com/api/webhooks/1/x', 'discord'],
    ['https://ptb.discord.com/api/webhooks/1/x', 'discord'],
    ['https://discordapp.com/api/webhooks/1/x', 'discord'],
    ['https://example.webhook.office.com/webhookb2/x', 'teams'],
  ])('knows %s', (url, service) => {
    expect(webhookService(url)).toBe(service)
  })

  it.each([
    'https://example.com/hooks.slack.com',
    'https://hooks.slack.com.example.com/services/x',
    'https://notdiscord.com/api/webhooks/1',
    'https://discord.com/channels/1',
    'https://examplewebhook.office.com/x',
    'https://example.com/?to=webhook.office.com',
    'not a url',
    undefined,
  ])('does not take %s for a chat service', (url) => {
    expect(webhookService(url)).toBeNull()
  })
})
