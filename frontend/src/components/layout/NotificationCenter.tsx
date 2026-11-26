import React, { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  X,
  CheckCheck,
  Trash2,
  Bell,
  AlertTriangle,
  Info,
  AlertOctagon,
  ExternalLink,
  ArrowRight,
} from 'lucide-react'
import { useNotificationStore } from '@/stores/notificationStore'
import { markAllNotificationsReadApi, markNotificationReadApi } from '@/services/api/system'
import { formatRelativeTime } from '@/utils/formatters'
import { cn } from '@/utils/cn'

interface NotificationCenterProps {
  isOpen: boolean
  onClose: () => void
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const { notifications, unreadCount, markAllAsRead, clearAll, dismissNotification } =
    useNotificationStore()

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleMarkAllRead = () => {
    markAllAsRead()
    markAllNotificationsReadApi().catch(() => {})
  }

  const getLevelIcon = (level: string) => {
    if (level === 'critical') return <AlertOctagon className="w-4 h-4 text-crimson-threat" />
    if (level === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-warning" />
    return <Info className="w-4 h-4 text-prism-blue" />
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-label="Security notifications panel">
      <div
        className="fixed inset-0 bg-[#191923]/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-8">
        <div className="w-screen max-w-md bg-canvas-primary border-l border-border-subtle flex flex-col shadow-prism-float">
          {/* Header */}
          <div className="p-5 border-b border-border-subtle flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-prism-violet/12 text-violet-intelligence flex items-center justify-center">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-text-primary">
                    Security Alerts
                  </h2>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-crimson-threat/14 text-crimson-threat text-[11px] font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-text-secondary">
                  Real-time threats &amp; lab detection notifications
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {notifications.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="p-2 rounded-xl hover:bg-canvas-secondary text-text-secondary hover:text-text-primary transition-colors"
                    title="Mark all as read"
                    aria-label="Mark all notifications as read"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      navigate('/app/notifications')
                    }}
                    className="p-2 rounded-xl hover:bg-canvas-secondary text-text-secondary hover:text-violet-intelligence transition-colors"
                    title="Open full Notifications page"
                    aria-label="Open full notifications inbox"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="p-2 rounded-xl hover:bg-canvas-secondary text-text-secondary hover:text-crimson-threat transition-colors"
                    title="Clear view"
                    aria-label="Clear visible alerts"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications panel"
                className="p-2 rounded-xl hover:bg-canvas-secondary text-text-secondary hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notification Items */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {notifications.length === 0 ? (
              <div className="text-center py-16 px-6 space-y-2">
                <Bell className="w-9 h-9 text-text-muted mx-auto opacity-60" />
                <p className="font-display text-sm font-bold text-text-primary">All caught up</p>
                <p className="text-xs text-text-secondary">
                  Detected threats from live monitoring, remote nodes, and lab runs appear here immediately.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'p-4 rounded-2xl border transition-all space-y-2',
                    !n.read
                      ? 'bg-prism-violet/[0.06] border-prism-violet/30'
                      : 'bg-canvas-secondary/60 border-border-subtle'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {getLevelIcon(n.level)}
                      <span className="font-display text-xs sm:text-sm font-bold text-text-primary truncate">
                        {n.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {formatRelativeTime(n.timestamp)}
                    </span>
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed">{n.message}</p>

                  <div className="flex items-center justify-between pt-1">
                    {n.link ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (n.backendId && !n.read) {
                            markNotificationReadApi(n.backendId).catch(() => {})
                          }
                          onClose()
                          navigate(n.link!)
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-violet-intelligence hover:underline"
                      >
                        View Investigation
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (n.backendId && !n.read) {
                          markNotificationReadApi(n.backendId).catch(() => {})
                        }
                        dismissNotification(n.id)
                      }}
                      className="text-[11px] text-text-muted hover:text-text-primary"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
