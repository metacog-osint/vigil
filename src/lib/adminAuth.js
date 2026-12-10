/**
 * Admin Authentication Utility
 * Provides system-level admin checks for platform administration
 *
 * A system admin is a user whose app_metadata.role is "admin". app_metadata is
 * set only on the server (the Supabase dashboard, SQL or the service role) and
 * travels in the signed access token, so a user cannot grant it to themselves
 * and no admin address is shipped in the public bundle. This check only decides
 * what the browser shows; the data behind admin pages is protected by RLS.
 */

/**
 * Check if a user is a system admin
 * @param {Object} user - User object from useAuth()
 * @returns {boolean}
 */
export function isSystemAdmin(user) {
  return user?.app_metadata?.role === 'admin'
}

/**
 * Hook-friendly admin check
 * @param {Object} user - User object from useAuth()
 * @returns {{ isAdmin: boolean }}
 */
export function checkAdminStatus(user) {
  return { isAdmin: isSystemAdmin(user) }
}

/**
 * Admin routes that should be restricted
 */
export const ADMIN_ROUTES = ['/ops', '/admin']

/**
 * Check if a path requires admin access
 * @param {string} path - Route path
 * @returns {boolean}
 */
export function isAdminRoute(path) {
  return ADMIN_ROUTES.some((route) => path.startsWith(route))
}

/**
 * Admin feature flags
 * Can be extended to check specific admin capabilities
 */
export const ADMIN_FEATURES = {
  viewOps: 'view_ops_dashboard',
  manageUsers: 'manage_users',
  viewAuditLogs: 'view_audit_logs',
  manageSubscriptions: 'manage_subscriptions',
  impersonateUsers: 'impersonate_users',
}

/**
 * Check if admin has a specific capability
 * For now, all admins have all capabilities
 * @param {Object} user - User object
 * @param {string} feature - Feature from ADMIN_FEATURES
 * @returns {boolean}
 */
export function hasAdminCapability(user, feature) {
  // For now, all system admins have all capabilities
  return isSystemAdmin(user)
}

export default {
  isSystemAdmin,
  checkAdminStatus,
  isAdminRoute,
  hasAdminCapability,
  ADMIN_ROUTES,
  ADMIN_FEATURES,
}
