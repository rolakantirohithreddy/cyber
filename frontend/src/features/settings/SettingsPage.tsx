import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sun, Moon, Monitor, Bell, Sliders, ShieldAlert, CheckCircle2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useThemeStore } from '@/stores/themeStore'
import { useAuthStore } from '@/stores/authStore'
import {
  getGlobalSettingsApi,
  getUserSettingsApi,
  updateGlobalSettingsApi,
  updateUserSettingsApi,
} from '@/services/api/system'
import { useNotificationStore } from '@/stores/notificationStore'
import { cn } from '@/utils/cn'

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { theme, setTheme } = useThemeStore()
  const addToast = useNotificationStore((s) => s.addToast)

  const isAdmin = (user?.role || '').toLowerCase() === 'admin'

  const { data: userSettings } = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettingsApi,
  })

  const { data: globalSettings } = useQuery({
    queryKey: ['global-settings'],
    queryFn: getGlobalSettingsApi,
    enabled: isAdmin,
  })

  const [emailAlerts, setEmailAlerts] = useState(false)
  const [flowWindow, setFlowWindow] = useState(5)
  const [riskThreshold, setRiskThreshold] = useState('Medium')

  useEffect(() => {
    if (userSettings) {
      setEmailAlerts(userSettings.email_alerts_critical)
      setFlowWindow(userSettings.flow_window_seconds)
      setRiskThreshold(userSettings.risk_threshold)
    }
  }, [userSettings])

  const saveUserMutation = useMutation({
    mutationFn: () =>
      updateUserSettingsApi({
        email_alerts_critical: emailAlerts,
        flow_window_seconds: flowWindow,
        risk_threshold: riskThreshold,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-settings'] })
      addToast({ type: 'success', title: 'Preferences Saved', message: 'Monitoring & notification settings updated.' })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Save Failed',
        message: err?.response?.data?.detail || 'Could not update user settings.',
      })
    },
  })

  const toggleLabMutation = useMutation({
    mutationFn: (enabled: boolean) => updateGlobalSettingsApi({ lab_enabled: enabled }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['global-settings'], updated)
      queryClient.invalidateQueries({ queryKey: ['lab-availability'] })
      addToast({
        type: 'success',
        title: updated.lab_enabled ? 'Developer Tools Enabled' : 'Developer Tools Hidden',
        message: updated.lab_enabled
          ? 'Virtual Camera Lab, Dataset Replay, and PCAP Analyzer are now available in the sidebar.'
          : 'Research & Lab routes have been disabled cleanly.',
      })
    },
    onError: (err: any) => {
      addToast({
        type: 'danger',
        title: 'Policy Update Error',
        message: err?.response?.data?.detail || 'Admin access required.',
      })
    },
  })

  return (
    <div className="max-w-4xl space-y-6">
      {/* Appearance & PRISM Theme */}
      <Card>
        <CardHeader>
          <CardTitle>PRISM Appearance &amp; Theme</CardTitle>
          <Badge variant="violet" className="capitalize">{theme}</Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[
            { id: 'light', label: 'PRISM Light', desc: 'Soft lavender canvas & vibrant cards', icon: Sun },
            { id: 'dark', label: 'PRISM Dark', desc: 'Obsidian depth with chromatic glow', icon: Moon },
            { id: 'system', label: 'System Auto', desc: 'Match OS color scheme preference', icon: Monitor },
          ].map((opt) => {
            const Icon = opt.icon
            const active = theme === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id as 'light' | 'dark' | 'system')}
                aria-pressed={active}
                className={cn(
                  'p-4 rounded-2xl border text-left transition-all space-y-2',
                  active
                    ? 'bg-prism-violet/10 border-prism-violet shadow-sm'
                    : 'bg-canvas-secondary/60 border-border-subtle hover:bg-canvas-secondary'
                )}
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5 text-violet-intelligence" />
                  {active && <CheckCircle2 className="w-4 h-4 text-emerald-signal" />}
                </div>
                <p className="font-display text-sm font-bold text-text-primary">{opt.label}</p>
                <p className="text-xs text-text-secondary">{opt.desc}</p>
              </button>
            )
          })}
        </CardContent>
      </Card>

      {/* Monitoring & Alert Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>
            <Sliders className="w-4 h-4 text-prism-mint" />
            Monitoring &amp; Alert Thresholds
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Flow Aggregation Window (seconds)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={flowWindow}
                onChange={(e) => setFlowWindow(Math.max(1, Math.min(120, Number(e.target.value) || 5)))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
              />
              <p className="text-[11px] text-text-muted">Between 1 and 120 seconds per flow window.</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary">
                Minimum Alert Severity
              </label>
              <select
                value={riskThreshold}
                onChange={(e) => setRiskThreshold(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-canvas-secondary/60 text-sm text-text-primary"
              >
                <option value="Medium">Medium &amp; Above</option>
                <option value="High">High &amp; Critical Only</option>
                <option value="Critical">Critical Only</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-canvas-secondary/70 border border-border-subtle cursor-pointer">
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-violet-intelligence shrink-0" />
              <div>
                <p className="font-display text-sm font-bold text-text-primary">
                  Critical Threat Email Alerts
                </p>
                <p className="text-xs text-text-secondary">
                  Send immediate Gmail SMTP emails when Critical severity threats are recorded.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              className="w-5 h-5 accent-[#7038F5] rounded"
            />
          </label>

          <div className="flex justify-end">
            <Button
              variant="primary"
              isLoading={saveUserMutation.isPending}
              onClick={() => saveUserMutation.mutate()}
            >
              Save Preferences
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Admin Policy: Developer Tools & Camera Lab Gate */}
      {isAdmin && globalSettings && (
        <Card>
          <CardHeader>
            <CardTitle>
              <ShieldAlert className="w-4 h-4 text-prism-peach" />
              Administrator Policy — Research &amp; Developer Tools
            </CardTitle>
            <Badge variant={globalSettings.lab_enabled ? 'emerald' : 'default'}>
              {globalSettings.lab_enabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-canvas-secondary border border-border-subtle">
              <div className="space-y-1">
                <p className="font-display text-sm font-bold text-text-primary">
                  Virtual Camera Lab, Dataset Replay &amp; PCAP Analyzer
                </p>
                <p className="text-xs text-text-secondary max-w-xl leading-relaxed">
                  Controls whether authorized analysts and administrators can access Developer Tools in the navigation sidebar and execute isolated localhost verification tools.
                </p>
              </div>
              <Button
                variant={globalSettings.lab_enabled ? 'danger' : 'primary'}
                isLoading={toggleLabMutation.isPending}
                onClick={() => toggleLabMutation.mutate(!globalSettings.lab_enabled)}
              >
                {globalSettings.lab_enabled ? 'Disable Developer Tools' : 'Enable Developer Tools'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-canvas-secondary/60 border border-border-subtle">
                <p className="text-text-secondary">Host Firewall Enforcement</p>
                <p className="font-bold text-text-primary mt-1">
                  {globalSettings.host_mitigation_enabled ? 'Active' : 'Simulation Safe Mode'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-canvas-secondary/60 border border-border-subtle">
                <p className="text-text-secondary">Max PCAP Upload</p>
                <p className="font-bold text-text-primary mt-1">
                  {globalSettings.max_pcap_size_mb} MB
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-canvas-secondary/60 border border-border-subtle">
                <p className="text-text-secondary">Alert Dedup Cooldown</p>
                <p className="font-bold text-text-primary mt-1">
                  {globalSettings.default_cooldown_seconds}s
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
export default SettingsPage
