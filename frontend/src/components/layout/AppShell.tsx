import React, { useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Sidebar } from './Sidebar'
import { TopCommandBar } from './TopCommandBar'
import { NotificationCenter } from './NotificationCenter'
import { CommandPalette } from './CommandPalette'
import { FloatingAssistant } from '@/features/assistant/FloatingAssistant'
import { useNotificationStore } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'
import { getNotificationsApi } from '@/services/api/system'
import { realtimeManager } from '@/services/realtime/eventManager'
import { formatPercent, formatTimeOnly } from '@/utils/formatters'
import { X, ArrowRight, ShieldAlert, CheckCircle2, AlertTriangle, Info } from 'lucide-react'
import { cn } from '@/utils/cn'

export const AppShell: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { token } = useAuthStore()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)

  const { toasts, removeToast, syncFromBackend, addNotification, addToast } =
    useNotificationStore()

  // Ctrl+K / Cmd+K global quick jump
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Sync persistent notifications + subscribe to real-time SSE threat stream
  useEffect(() => {
    if (!token) return
    let active = true

    getNotificationsApi(60)
      .then((records) => {
        if (active && Array.isArray(records)) {
          syncFromBackend(records)
        }
      })
      .catch(() => {})

    const unsubIncident = realtimeManager.subscribe('incident', (evt) => {
      const payload = evt.data || {}
      const incId = payload.id ?? payload.incident_id ?? null
      const attackType = payload.attack_type || payload.prediction || 'Security Threat'
      const riskLabel = payload.risk_label || 'High'
      const conf = typeof payload.confidence === 'number' ? payload.confidence : undefined
      const sourceIp = payload.source_ip || 'Unknown source'
      const sourceOrigin = payload.source || 'live'
      const timestamp = payload.timestamp || evt.timestamp

      const level =
        riskLabel.toLowerCase() === 'critical' || riskLabel.toLowerCase() === 'high'
          ? 'critical'
          : riskLabel.toLowerCase() === 'medium'
          ? 'warning'
          : 'info'

      addNotification({
        incidentId: incId,
        title: `${riskLabel} Threat: ${attackType}`,
        message: `Source: ${sourceIp} • Confidence ${conf !== undefined ? formatPercent(conf) : '—'} • Origin: ${sourceOrigin}`,
        level,
        severityLabel: riskLabel,
        attackType,
        sourceIp,
        confidence: conf,
        source: sourceOrigin,
        timestamp,
        link: incId ? `/app/incidents/${incId}` : '/app/incidents',
      })

      addToast({
        type: level === 'critical' ? 'danger' : level === 'warning' ? 'warning' : 'info',
        title: `${riskLabel} Threat Detected: ${attackType}`,
        message: `Affected device/source: ${sourceIp}`,
        attackType,
        sourceIp,
        confidence: conf,
        severityLabel: riskLabel,
        source: sourceOrigin,
        timestamp,
        incidentId: incId,
        link: incId ? `/app/incidents/${incId}` : '/app/incidents',
      })

      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['traffic-analytics'] })
      queryClient.invalidateQueries({ queryKey: ['traffic-timeline'] })
      queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
    })

    const unsubMitigation = realtimeManager.subscribe('mitigation', () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] })
      queryClient.invalidateQueries({ queryKey: ['traffic-analytics'] })
    })

    return () => {
      active = false
      unsubIncident()
      unsubMitigation()
    }
  }, [token, syncFromBackend, addNotification, addToast, queryClient])

  return (
    <div className="min-h-screen flex bg-canvas text-text-primary">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopCommandBar
          onOpenCommandPalette={() => setCommandOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 sm:py-7 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Real-time Notification Slide-over & Command Search */}
      <NotificationCenter
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
      <CommandPalette isOpen={commandOpen} onClose={() => setCommandOpen(false)} />

      {/* Persistent Floating AI SOC Assistant */}
      <FloatingAssistant />

      {/* Live Threat & Action Toast Alerts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
        >
          {toasts.map((toast) => {
            const ToastIcon =
              toast.type === 'danger'
                ? ShieldAlert
                : toast.type === 'warning'
                ? AlertTriangle
                : toast.type === 'success'
                ? CheckCircle2
                : Info

            return (
              <div
                key={toast.id}
                className={cn(
                  'pointer-events-auto rounded-[20px] bg-canvas-primary border shadow-prism-float p-4 space-y-2',
                  toast.type === 'danger'
                    ? 'border-crimson-threat/45'
                    : toast.type === 'warning'
                    ? 'border-prism-peach/70'
                    : toast.type === 'success'
                    ? 'border-prism-mint/60'
                    : 'border-prism-violet/40'
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ToastIcon
                      className={cn(
                        'w-5 h-5 shrink-0 mt-0.5',
                        toast.type === 'danger'
                          ? 'text-crimson-threat'
                          : toast.type === 'warning'
                          ? 'text-amber-warning'
                          : toast.type === 'success'
                          ? 'text-emerald-signal'
                          : 'text-violet-intelligence'
                      )}
                    />
                    <div className="min-w-0">
                      <p className="font-display text-xs sm:text-sm font-extrabold text-text-primary truncate">
                        {toast.title}
                      </p>
                      <p className="text-xs text-text-secondary mt-0.5 break-words">
                        {toast.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeToast(toast.id)}
                    aria-label="Dismiss notification"
                    className="p-1 rounded-lg text-text-muted hover:text-text-primary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(toast.confidence !== undefined || toast.source || toast.link) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-subtle text-[11px]">
                    <span className="text-text-muted">
                      {toast.severityLabel ? `${toast.severityLabel} • ` : ''}
                      {toast.confidence !== undefined ? `${formatPercent(toast.confidence)} conf` : ''}
                      {toast.source ? ` • ${toast.source}` : ''}
                      {toast.timestamp ? ` • ${formatTimeOnly(toast.timestamp)}` : ''}
                    </span>

                    {toast.link && (
                      <button
                        type="button"
                        onClick={() => {
                          removeToast(toast.id)
                          navigate(toast.link!)
                        }}
                        className="inline-flex items-center gap-1 font-bold text-violet-intelligence hover:underline"
                      >
                        View Investigation
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
