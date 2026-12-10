import { describe, expect, it } from 'vitest'
import { checkAdminStatus, isSystemAdmin } from '../adminAuth'

describe('isSystemAdmin', () => {
  it('trusts only the server-set app_metadata role', () => {
    expect(isSystemAdmin({ email: 'a@example.com', app_metadata: { role: 'admin' } })).toBe(true)
  })

  it('ignores the email address and user-editable metadata', () => {
    expect(isSystemAdmin({ email: 'a@example.com' })).toBe(false)
    expect(isSystemAdmin({ email: 'a@example.com', user_metadata: { role: 'admin' } })).toBe(false)
    expect(isSystemAdmin({ app_metadata: { role: 'analyst' } })).toBe(false)
    expect(isSystemAdmin(null)).toBe(false)
  })

  it('ships no admin addresses', () => {
    expect(checkAdminStatus({ app_metadata: { role: 'admin' } })).toEqual({ isAdmin: true })
  })
})
