/**
 * Every Edge Function here writes with the service-role key and takes run options from the request body, so only a
 * service-role caller (the scheduled worker) may start one. The gateway (verify_jwt) has already checked the token's
 * signature; this reads its role claim and refuses anything else, including the public anon key.
 */
export function callerRole(req: Request): string | null {
  const header = req.headers.get('authorization') || ''
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  if (!match) return null
  const parts = match[1].split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')))
    return typeof payload?.role === 'string' ? payload.role : null
  } catch {
    return null
  }
}

export function refuseUnlessServiceRole(req: Request): Response | null {
  if (callerRole(req) === 'service_role') return null
  return new Response(JSON.stringify({ success: false, error: 'service role only' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  })
}
