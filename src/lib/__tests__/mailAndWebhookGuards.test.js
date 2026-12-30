// @vitest-environment node
/**
 * /api/send-email mails only the caller's own confirmed address from server
 * templates, and an alert webhook may only name a public https host.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.hoisted(() => {
  process.env.RESEND_API_KEY = 'placeholder-not-a-key'
})
vi.mock('../../../api/_lib/supabase-auth.js', () => ({ verifyRequest: vi.fn() }))

import { verifyRequest } from '../../../api/_lib/supabase-auth.js'
import { checkOutboundUrl } from '../../../api/_lib/outboundUrl.js'
import sendEmail, { recipientFor, TEMPLATES } from '../../../api/send-email.js'

const post = (url, body) =>
  new Request(url, {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

describe('checkOutboundUrl', () => {
  it.each([
    'https://hooks.slack.com/services/T/B/x',
    'https://discord.com/api/webhooks/1/abc',
    'https://example.com:8443/hook',
    'https://8.8.8.8/hook',
    'https://[2606:4700::1111]/hook',
  ])('allows %s', (u) => {
    expect(checkOutboundUrl(u).ok).toBe(true)
  })

  it.each([
    'http://example.com/hook',
    'ftp://example.com/',
    'https://user:pw@example.com/',
    'https://example.com:22/',
    'https://localhost/',
    'https://api.localhost/',
    'https://printer.local/',
    'https://metadata.google.internal/',
    'https://intranet/',
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f.1/',
    'https://10.1.2.3/',
    'https://172.20.0.1/',
    'https://192.168.1.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://100.64.0.1/',
    'https://0.0.0.0/',
    'https://[::1]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[::ffff:a9fe:a9fe]/',
    'https://[fd00::1]/',
    'https://[fe80::1]/',
    'not a url',
    '',
    42,
  ])('refuses %s', (u) => {
    expect(checkOutboundUrl(u).ok).toBe(false)
  })
})

describe('/api/send-email', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    verifyRequest.mockReset()
  })

  it('sends only to a confirmed address of the caller', () => {
    expect(recipientFor({ email: 'a@b.co', email_confirmed_at: '2026-01-01' })).toBe('a@b.co')
    expect(recipientFor({ email: 'a@b.co', email_confirmed_at: null })).toBeNull()
    expect(recipientFor({ email: '', email_confirmed_at: '2026-01-01' })).toBeNull()
  })

  it('has only server-side templates', () => {
    expect(Object.keys(TEMPLATES)).toEqual(['test'])
  })

  it('ignores a client-chosen recipient, subject and body', async () => {
    verifyRequest.mockResolvedValue({
      user: { id: 'u1', email: 'me@example.com', email_confirmed_at: '2026-01-01' },
      error: null,
    })
    const res = await sendEmail(
      post('https://vigil.test/api/send-email', {
        to: 'victim@example.org',
        subject: 'Reset your password',
        html: '<a href="https://evil.example">x</a>',
      })
    )
    expect(res.status).toBe(400)
  })

  it('sends the server template to the caller even when the body names someone else', async () => {
    verifyRequest.mockResolvedValue({
      user: { id: 'u3', email: 'me@example.com', email_confirmed_at: '2026-01-01' },
      error: null,
    })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'm1' }), { status: 200 }))
    const res = await sendEmail(
      post('https://vigil.test/api/send-email', {
        template: 'test',
        to: 'victim@example.org',
        subject: 'Reset your password',
        html: '<a href="https://evil.example">x</a>',
      })
    )
    expect(res.status).toBe(200)
    const sent = JSON.parse(fetchSpy.mock.calls[0][1].body)
    expect(sent.to).toEqual(['me@example.com'])
    expect(sent.subject).toBe('Vigil: test email')
    expect(sent.html).not.toContain('evil.example')
  })

  it('refuses an account with no confirmed address', async () => {
    verifyRequest.mockResolvedValue({ user: { id: 'u2', email: 'x@example.com' }, error: null })
    const res = await sendEmail(post('https://vigil.test/api/send-email', { template: 'test' }))
    expect(res.status).toBe(403)
  })
})
