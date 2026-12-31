/**
 * AlertSettingsSection - Real-time alert configuration
 * Allows users to configure push notifications and email alerts
 */

import { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import {
  isPushSupported,
  isPushSubscribed,
  subscribeToPush,
  unsubscribeFromPush,
  getAlertPreferences,
  updateAlertPreferences,
} from '../lib/alerts'
import { Tooltip } from './Tooltip'

const TIMEZONES = [
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Central European (CET)' },
  { value: 'Asia/Tokyo', label: 'Japan (JST)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Australia/Sydney', label: 'Sydney (AEST)' },
]

const EVENT_TYPES = [
  {
    id: 'ransomware',
    label: 'Ransomware Incidents',
    description: 'New victim claims on leak sites',
  },
  { id: 'kev', label: 'CISA KEV Additions', description: 'CVEs added to Known Exploited list' },
  { id: 'cisa_alert', label: 'CISA Alerts', description: 'Security advisories from CISA' },
  {
    id: 'watchlist',
    label: 'Watchlist Activity',
    description: 'Updates to actors/CVEs you follow',
  },
  { id: 'vendor_cve', label: 'Vendor CVEs', description: 'CVEs affecting your tech stack' },
]

const SEVERITY_LEVELS = [
  { value: 'critical', label: 'Critical Only' },
  { value: 'high', label: 'High & Above' },
  { value: 'medium', label: 'Medium & Above' },
  { value: 'low', label: 'Low & Above' },
  { value: 'info', label: 'All Severities' },
]

export default function AlertSettingsSection() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(false)

  // Push notification state
  const [pushSupported, setPushSupported] = useState(false)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)

  // Preferences state
  const [preferences, setPreferences] = useState({
    push_enabled: true,
    push_ransomware: true,
    push_kev: true,
    push_cisa_alerts: true,
    push_watchlist: true,
    push_vendor_cve: true,
    email_alerts: true,
    email_instant_alerts: false,
    digest_frequency: 'daily',
    digest_time: '08:00',
    quiet_hours_enabled: false,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:00',
    timezone: 'UTC',
    severity_threshold: 'low',
  })

  useEffect(() => {
    if (user?.id) {
      loadData()
    }
  }, [user?.id])

  useEffect(() => {
    // Check push support
    setPushSupported(isPushSupported())
    checkPushSubscription()
  }, [])

  async function loadData() {
    setLoading(true)
    setError(null)

    try {
      setPreferences(await getAlertPreferences(user.id))
    } catch (err) {
      console.error('Failed to load alert settings:', err)
      setError('Failed to load alert settings')
    } finally {
      setLoading(false)
    }
  }

  async function checkPushSubscription() {
    if (isPushSupported()) {
      const subscribed = await isPushSubscribed()
      setPushSubscribed(subscribed)
    }
  }

  async function handleTogglePush() {
    setPushLoading(true)
    setError(null)

    try {
      if (pushSubscribed) {
        await unsubscribeFromPush(user.id)
        setPushSubscribed(false)
      } else {
        await subscribeToPush(user.id)
        setPushSubscribed(true)
      }
    } catch (err) {
      console.error('Push toggle failed:', err)
      setError(err.message || 'Failed to update push notifications')
    } finally {
      setPushLoading(false)
    }
  }

  async function handleSavePreferences() {
    setSaving(true)
    setError(null)
    setSuccess(false)

    try {
      await updateAlertPreferences(user.id, preferences)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      console.error('Failed to save preferences:', err)
      setError('Failed to save preferences')
    } finally {
      setSaving(false)
    }
  }

  function handlePreferenceChange(key, value) {
    setPreferences((prev) => ({ ...prev, [key]: value }))
  }

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-gray-800 rounded w-1/3"></div>
        <div className="h-32 bg-gray-800 rounded"></div>
        <div className="h-32 bg-gray-800 rounded"></div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4 text-green-400">
          Alert preferences saved successfully!
        </div>
      )}

      {/* Push Notifications */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-white">Push Notifications</h4>
            <p className="text-xs text-gray-500 mt-1">
              Receive instant browser notifications for important events
            </p>
          </div>
          {pushSupported ? (
            <button
              onClick={handleTogglePush}
              disabled={pushLoading}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                pushSubscribed ? 'bg-cyber-primary' : 'bg-gray-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  pushSubscribed ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          ) : (
            <span className="text-xs text-gray-500">Not supported in this browser</span>
          )}
        </div>

        {pushSubscribed && (
          <div className="bg-gray-800/50 rounded-lg p-4 space-y-3">
            <p className="text-sm text-gray-400 mb-3">
              Choose which events trigger push notifications:
            </p>

            {EVENT_TYPES.map((event) => (
              <label key={event.id} className="flex items-center justify-between">
                <div>
                  <span className="text-sm text-gray-300">{event.label}</span>
                  <p className="text-xs text-gray-500">{event.description}</p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences[`push_${event.id}`] ?? true}
                  onChange={(e) => handlePreferenceChange(`push_${event.id}`, e.target.checked)}
                  className="rounded border-gray-600 text-cyber-primary focus:ring-cyber-primary"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Email Alerts */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-white">Email Alerts</h4>
            <p className="text-xs text-gray-500 mt-1">Receive email notifications and digests</p>
          </div>
          <button
            onClick={() => handlePreferenceChange('email_alerts', !preferences.email_alerts)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              preferences.email_alerts ? 'bg-cyber-primary' : 'bg-gray-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                preferences.email_alerts ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {preferences.email_alerts && (
          <div className="bg-gray-800/50 rounded-lg p-4 space-y-4">
            {/* Instant Alerts */}
            <label className="flex items-center justify-between">
              <div>
                <span className="text-sm text-gray-300">Instant Critical Alerts</span>
                <p className="text-xs text-gray-500">
                  Send email immediately for critical events (not just in digest)
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.email_instant_alerts}
                onChange={(e) => handlePreferenceChange('email_instant_alerts', e.target.checked)}
                className="rounded border-gray-600 text-cyber-primary focus:ring-cyber-primary"
              />
            </label>

            {/* Digest Frequency */}
            <div>
              <label className="block text-sm text-gray-300 mb-2">Digest Frequency</label>
              <select
                value={preferences.digest_frequency}
                onChange={(e) => handlePreferenceChange('digest_frequency', e.target.value)}
                className="cyber-input w-full"
              >
                <option value="none">No digest (alerts only)</option>
                <option value="daily">Daily digest</option>
                <option value="weekly">Weekly digest</option>
              </select>
            </div>

            {preferences.digest_frequency !== 'none' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-300 mb-2">Digest Time</label>
                  <input
                    type="time"
                    value={preferences.digest_time}
                    onChange={(e) => handlePreferenceChange('digest_time', e.target.value)}
                    className="cyber-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-300 mb-2">Timezone</label>
                  <select
                    value={preferences.timezone}
                    onChange={(e) => handlePreferenceChange('timezone', e.target.value)}
                    className="cyber-input w-full"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Severity Threshold */}
            <div>
              <label className="block text-sm text-gray-300 mb-2">
                Minimum Severity
                <Tooltip content="Only receive alerts for events at or above this severity level">
                  <span className="ml-1 text-gray-500 cursor-help">(?)</span>
                </Tooltip>
              </label>
              <select
                value={preferences.severity_threshold}
                onChange={(e) => handlePreferenceChange('severity_threshold', e.target.value)}
                className="cyber-input w-full"
              >
                {SEVERITY_LEVELS.map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Quiet Hours */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-white">Quiet Hours</h4>
            <p className="text-xs text-gray-500 mt-1">
              Suppress non-critical alerts during specified hours
            </p>
          </div>
          <button
            onClick={() =>
              handlePreferenceChange('quiet_hours_enabled', !preferences.quiet_hours_enabled)
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              preferences.quiet_hours_enabled ? 'bg-cyber-primary' : 'bg-gray-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                preferences.quiet_hours_enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {preferences.quiet_hours_enabled && (
          <div className="bg-gray-800/50 rounded-lg p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-300 mb-2">Start Time</label>
                <input
                  type="time"
                  value={preferences.quiet_hours_start}
                  onChange={(e) => handlePreferenceChange('quiet_hours_start', e.target.value)}
                  className="cyber-input w-full"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-2">End Time</label>
                <input
                  type="time"
                  value={preferences.quiet_hours_end}
                  onChange={(e) => handlePreferenceChange('quiet_hours_end', e.target.value)}
                  className="cyber-input w-full"
                />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Critical alerts will still be delivered during quiet hours
            </p>
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex justify-end pt-4 border-t border-gray-800">
        <button onClick={handleSavePreferences} disabled={saving} className="cyber-button-primary">
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>
    </div>
  )
}
