import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Settings,
  Shield,
  Sliders,
  Save,
  Sun,
  Moon,
  Monitor,
  User as UserIcon,
  Bell,
  FlaskConical,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import {
  getUserSettingsApi,
  updateUserSettingsApi,
  getGlobalSettingsApi,
  updateGlobalSettingsApi,
} from '@/services/api/system'
import type { UserSettings } from '@/services/api/types'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { PageIntroBanner, GlossaryTerm } from '@/components/ui/GlossaryTerm'
import { useNotificationStore } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'
import { useThemeStore, type ThemeMode } from '@/stores/themeStore'
import { cn } from '@/utils/cn'

type SettingsTab = 'appearance' | 'profile' | 'notifications' | 'admin'

export const SettingsPage: React.FC<{ initialTab?: SettingsTab }> = ({ initialTab = 'appearance' }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { addToast } = useNotificationStore()
  const { user } = useAuthStore()
  const { theme, setTheme } = useThemeStore()
  const isAdmin = user?.role === 'admin'

  const urlTab = searchParams.get('tab') as SettingsTab | null
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    urlTab && ['appearance', 'profile', 'notifications', 'admin'].includes(urlTab) ? urlTab : initialTab
  )

  useEffect(() => {
    if (urlTab && ['appearance', 'profile', 'notifications', 'admin'].includes(urlTab)) {
      setActiveTab(urlTab)
    } else {
      setActiveTab(initialTab)
    }
  }, [urlTab, initialTab])

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab)
    setSearchParams(tab === 'appearance' ? {} : { tab })
  }

  const { data: userSettings } = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettingsApi,
  })

  const { data: globalSettings } = useQuery({
    queryKey: ['global-settings'],
    queryFn: getGlobalSettingsApi,
    enabled: isAdmin,
  })

  const [formData, setFormData] = useState<UserSettings>({
    email_alerts_critical: true,
    flow_window_seconds: 5,
    risk_threshold: 'High',
  })

  useEffect(() => {
    if (userSettings) {
      setFormData(userSettings)
    }
  }, [userSettings])

  const saveMutation = useMutation({
    mutationFn: (updated: Partial<UserSettings>) => updateUserSettingsApi(updated),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-settings'] })
      addToast({
        title: 'Preferences Saved',
        message: 'Your monitoring and alert settings have been updated.',
        type: 'success',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Save Failed',
        message: err.message || 'Could not update settings.',
        type: 'danger',
      })
    },
  })

  const toggleLabMutation = useMutation({
    mutationFn: (enabled: boolean) => updateGlobalSettingsApi({ lab_enabled: enabled }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['global-settings'] })
      queryClient.invalidateQueries({ queryKey: ['lab-availability'] })
      addToast({
        title: updated.lab_enabled ? 'Research Lab Enabled' : 'Research Lab Disabled',
        message: updated.lab_enabled
          ? 'Developer Tools section is now available to authorized analysts & admins (collapsed by default).'
          : 'Research Laboratory routes and sidebar Developer Tools have been locked.',
        type: updated.lab_enabled ? 'success' : 'info',
      })
    },
    onError: (err: any) => {
      addToast({
        title: 'Policy Update Failed',
        message: err.message || 'Unable to update Research Lab setting.',
        type: 'danger',
      })
    },
  })

  const themeChoices: Array<{
    id: ThemeMode
    title: string
    subtitle: string
    icon: React.ComponentType<{ className?: string }>
  }> = [
    {
      id: 'light',
      title: 'Light Theme (Daylight Aurora)',
      subtitle: 'Warm off-white canvas, soft indigo-cyan glow, crisp dark typography',
      icon: Sun,
    },
    {
      id: 'dark',
      title: 'Dark Theme (Atmospheric Charcoal)',
      subtitle: 'Deep charcoal & violet depth with balanced cyan/teal accents',
      icon: Moon,
    },
    {
      id: 'system',
      title: 'Match Device Theme',
      subtitle: 'Automatically follows your operating system light or dark preference',
      icon: Monitor,
    },
  ]

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'appearance', label: 'Appearance', icon: Sun },
    { id: 'profile', label: 'Profile & Security', icon: UserIcon },
    { id: 'notifications', label: 'Alerts & Monitoring', icon: Bell },
    { id: 'admin', label: 'Administration', icon: Shield },
  ]

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageIntroBanner
        title="Settings & Governance"
        dataKind="live"
        safetyNote="Personal preferences affect only your account; Administration policies are Admin-only"
        description="Customize Light or Dark appearance, update your profile and password, adjust monitoring alert thresholds, or (for administrators) enable the Research Laboratory."
      />

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3" role="tablist" aria-label="Settings tabs">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
                active
                  ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                  : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
              )}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* ── Appearance Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'appearance' && (
        <Card className="p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-text-primary">Theme &amp; Visual Comfort</h2>
            <p className="text-sm text-text-secondary mt-0.5">
              Choose the color theme used across the public site, charts, forms, and security console.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {themeChoices.map((choice) => {
              const Icon = choice.icon
              const selected = theme === choice.id
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => setTheme(choice.id)}
                  className={cn(
                    'text-left p-5 rounded-xl border transition-all space-y-2',
                    selected
                      ? 'bg-violet-intelligence/10 border-violet-intelligence shadow-violet-glow'
                      : 'bg-canvas-secondary/70 border-border-subtle hover:border-border-strong'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-lg bg-canvas-primary border border-border-subtle flex items-center justify-center">
                      <Icon className="w-4 h-4 text-violet-intelligence" />
                    </div>
                    {selected && <CheckCircle2 className="w-4 h-4 text-emerald-signal" />}
                  </div>
                  <div className="font-display text-sm font-semibold text-text-primary">{choice.title}</div>
                  <p className="text-xs text-text-secondary leading-relaxed">{choice.subtitle}</p>
                </button>
              )
            })}
          </div>
        </Card>
      )}

      {/* ── Profile & Account Security Tab ─────────────────────────────────── */}
      {activeTab === 'profile' && <ProfilePage />}

      {/* ── Notifications & Monitoring Preferences Tab ─────────────────────── */}
      {activeTab === 'notifications' && (
        <Card className="p-6 space-y-5 max-w-3xl">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-text-primary flex items-center gap-2">
                <Sliders className="w-4 h-4 text-violet-intelligence" />
                <span>Notifications &amp; Monitoring Preferences</span>
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Adjust how frequently traffic summaries run and when critical alerts trigger notifications.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => saveMutation.mutate(formData)}
              disabled={saveMutation.isPending}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {saveMutation.isPending ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl bg-canvas-secondary border border-border-subtle">
              <div>
                <div className="text-sm font-semibold text-text-primary">Critical Threat Notifications</div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Send real-time alert notifications (and optional Gmail alerts when SMTP is configured) for Critical detections.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Critical Threat Notifications"
                checked={formData.email_alerts_critical}
                onChange={(e) => setFormData({ ...formData, email_alerts_critical: e.target.checked })}
                className="w-4 h-4 rounded border-border-strong cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2.5">
              <div className="flex justify-between items-center text-sm">
                <span className="font-semibold text-text-primary flex items-center gap-2">
                  <GlossaryTerm termKey="network flow" label="Flow Window" /> Duration:{' '}
                  <span className="text-violet-intelligence font-mono">{formData.flow_window_seconds}s</span>
                </span>
                <span className="text-xs text-text-muted">Recommended: 5s</span>
              </div>
              <input
                type="range"
                aria-label="Packet flow window seconds"
                min={1}
                max={30}
                value={formData.flow_window_seconds}
                onChange={(e) =>
                  setFormData({ ...formData, flow_window_seconds: parseInt(e.target.value, 10) })
                }
                className="w-full accent-violet-intelligence cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-text-muted">
                <span>1s (Faster detection)</span>
                <span>30s (Longer flow summary)</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle space-y-2">
              <label htmlFor="risk-threshold-select" className="text-sm font-semibold text-text-primary block">
                Alert Escalation <GlossaryTerm termKey="risk score" label="Risk Score" /> Threshold
              </label>
              <select
                id="risk-threshold-select"
                value={formData.risk_threshold}
                onChange={(e) => setFormData({ ...formData, risk_threshold: e.target.value })}
                className="w-full bg-canvas-primary border border-border-strong rounded-lg text-sm px-3 py-2 text-text-primary focus:outline-none focus:border-violet-intelligence"
              >
                <option value="Critical">Critical Only (Highest urgency threats)</option>
                <option value="High">High &amp; Critical (Balanced recommended default)</option>
                <option value="Medium">Medium, High &amp; Critical (Verbose alerting)</option>
              </select>
            </div>
          </div>
        </Card>
      )}

      {/* ── Administration Tab (Safety Policies + Research Lab Control) ────── */}
      {activeTab === 'admin' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h2 className="font-display text-base font-semibold text-text-primary flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-violet-intelligence" />
                <span>Research &amp; Developer Laboratory Control</span>
              </h2>
              <Badge variant={isAdmin ? 'violet' : 'neutral'}>
                {isAdmin ? 'Admin Control' : 'Admin Only'}
              </Badge>
            </div>

            <p className="text-sm text-text-secondary leading-relaxed">
              Keeps Virtual IoT Lab terminals, Dataset Replay, and offline PCAP testing hidden from everyday workflows until an administrator enables them for demonstrations or evaluation.
            </p>

            {isAdmin ? (
              <div className="space-y-4 pt-1">
                <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-text-primary">
                      Research Laboratory Availability
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {globalSettings?.lab_enabled
                        ? 'Enabled — collapsed Developer Tools section is unlocked for Analysts & Admins.'
                        : 'Disabled — all lab routes and Developer Tools controls remain hidden and blocked.'}
                    </p>
                  </div>
                  <Button
                    variant={globalSettings?.lab_enabled ? 'danger' : 'primary'}
                    size="sm"
                    className="whitespace-nowrap shrink-0"
                    disabled={toggleLabMutation.isPending}
                    onClick={() => toggleLabMutation.mutate(!globalSettings?.lab_enabled)}
                  >
                    {globalSettings?.lab_enabled ? 'Disable Lab' : 'Enable Lab'}
                  </Button>
                </div>

                {globalSettings?.lab_enabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/app/lab')}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Open Virtual IoT Lab
                  </Button>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-canvas-secondary border border-border-subtle text-xs text-text-secondary">
                Signed in as <strong className="uppercase">{user?.role || 'viewer'}</strong>. Only an Administrator can enable or disable Research Laboratory access.
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h2 className="font-display text-base font-semibold text-text-primary flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-signal" />
                <span>Safety Guardrails</span>
              </h2>
              <Badge variant="emerald">Active Protection</Badge>
            </div>

            <div className="space-y-3 text-sm">
              <div className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle">
                <div className="font-semibold text-text-primary">Host Firewall Enforcement</div>
                <p className="text-xs text-text-secondary mt-0.5">
                  {!isAdmin
                    ? 'Controlled by host policy.'
                    : globalSettings?.host_mitigation_enabled
                    ? 'Active OS containment enabled (verified approvals only).'
                    : 'Safe sandbox mode (audits rules without altering host firewall).'}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle">
                <div className="font-semibold text-text-primary">Router &amp; Loopback Protection</div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Safety Validator automatically refuses any mitigation targeting your default gateway, DNS resolver, or localhost.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-canvas-secondary border border-border-subtle">
                <div className="font-semibold text-text-primary">Mandatory Rollback Support</div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Every applied block records an undo reference so analysts can restore normal access at any time.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

export default SettingsPage
