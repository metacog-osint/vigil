// @vitest-environment node
/**
 * A request to /api/v1 without an API key gets a 401, also when the server has no Supabase settings
 * (production returned 500 FUNCTION_INVOCATION_FAILED because auth.js built its client at import).
 */
import { describe, expect, it, vi } from 'vitest'

vi.stubEnv('SUPABASE_URL', '')
vi.stubEnv('VITE_SUPABASE_URL', '')
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

const endpoints = ['actors', 'incidents', 'iocs', 'vulnerabilities', 'export']

describe('/api/v1 without a key', () => {
  for (const name of endpoints) {
    it(`${name} answers 401, not a crash`, async () => {
      const { default: handler } = await import(`../../../api/v1/${name}.js`)
      const res = await handler(new Request(`https://vigil.test/api/v1/${name}`))
      expect(res.status).toBe(401)
    })
  }
})
