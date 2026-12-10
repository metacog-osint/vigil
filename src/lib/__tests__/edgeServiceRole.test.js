// @vitest-environment node
/**
 * Edge Functions accept only a service-role caller (supabase/functions/_shared/serviceRole.ts).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  callerRole,
  refuseUnlessServiceRole,
} from '../../../supabase/functions/_shared/serviceRole.ts'

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (payload) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.sig`
const req = (auth) =>
  new Request('https://x/functions/v1/f', auth ? { headers: { Authorization: auth } } : {})

describe('serviceRole', () => {
  it('reads the role claim', () => {
    expect(callerRole(req(`Bearer ${token({ role: 'service_role' })}`))).toBe('service_role')
    expect(callerRole(req(`Bearer ${token({ role: 'anon' })}`))).toBe('anon')
    expect(callerRole(req('Bearer not-a-jwt'))).toBeNull()
    expect(callerRole(req())).toBeNull()
  })
  it('refuses the anon key and missing tokens, allows service role', async () => {
    expect(refuseUnlessServiceRole(req(`Bearer ${token({ role: 'service_role' })}`))).toBeNull()
    for (const r of [
      req(`Bearer ${token({ role: 'anon' })}`),
      req(`Bearer ${token({ role: 'authenticated' })}`),
      req(),
    ]) {
      const res = refuseUnlessServiceRole(r)
      expect(res.status).toBe(403)
      expect((await res.json()).success).toBe(false)
    }
  })
})

describe('every Edge Function checks the role first', () => {
  const dir = join(__dirname, '../../../supabase/functions')
  const fns = readdirSync(dir).filter(
    (n) => !n.startsWith('_') && existsSync(join(dir, n, 'index.ts'))
  )
  it('finds the functions', () => expect(fns.length).toBeGreaterThanOrEqual(18))
  for (const n of fns) {
    it(n, () => {
      const src = readFileSync(join(dir, n, 'index.ts'), 'utf8')
      expect(src).toMatch(
        /Deno\.serve\(async \((\w+)[^)]*\) => \{\r?\n\s+const refused = refuseUnlessServiceRole\(\1\)\r?\n\s+if \(refused\) return refused/
      )
    })
  }
})
