import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, FileText, History, ArrowRight } from 'lucide-react'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { AuditLogsPage } from '@/features/logs/AuditLogsPage'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useNotificationStore } from '@/stores/notificationStore'
import { markAllNotificationsReadApi, markNotificationReadApi } from '@/services/api/system'
import { formatTimestamp } from '@/utils/formatters'
import { cn } from '@/utils/cn'

interface ReportsHistoryPageProps {
  defaultTab?: 'reports' | 'logs' | 'notifications'
}

export const ReportsHistoryPage: React.FC<ReportsHistoryPageProps> = ({
  defaultTab = 'reports',
}) => {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'reports' | 'logs' | 'notifications'>(defaultTab)
  const { notifications, unreadCount, markAllAsRead } = useNotificationStore()

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Reports and History views"
        className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-canvas-primary border border-border-subtle shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reports'}
          onClick={() => setTab('reports')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'reports'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <FileText className="w-4 h-4" />
          Incident Reports
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'logs'}
          onClick={() => setTab('logs')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'logs'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <History className="w-4 h-4" />
          Audit Logs
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'notifications'}
          onClick={() => setTab('notifications')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'notifications'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <Bell className="w-4 h-4" />
          Notifications
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-extrabold">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {tab === 'reports' ? (
        <ReportsPage />
      ) : tab === 'logs' ? (
        <AuditLogsPage />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Notification Inbox ({notifications.length})</CardTitle>
            {notifications.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  markAllAsRead()
                  markAllNotificationsReadApi().catch(() => {})
                }}
                leftIcon={<CheckCheck className="w-3.5 h-3.5" />}
              >
                Mark All Read
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-text-secondary text-center py-8">
                No security notifications recorded yet.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-2xl bg-canvas-secondary border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={n.level === 'critical' ? 'danger' : n.level === 'warning' ? 'warning' : 'info'}
                      >
                        {n.severityLabel || n.level}
                      </Badge>
                      <span className="font-display text-sm font-bold text-text-primary">
                        {n.title}
                      </span>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-crimson-threat" />}
                    </div>
                    <p className="text-xs text-text-secondary">{n.message}</p>
                    <p className="text-[11px] text-text-muted">{formatTimestamp(n.timestamp)}</p>
                  </div>
                  {n.link && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        if (n.backendId && !n.read) {
                          markNotificationReadApi(n.backendId).catch(() => {})
                        }
                        navigate(n.link!)
                      }}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Investigate
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
export default ReportsHistoryPage
