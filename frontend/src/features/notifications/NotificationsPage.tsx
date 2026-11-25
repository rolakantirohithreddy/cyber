import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, ExternalLink, RefreshCw, AlertCircle } from 'lucide-react'
import {
  getNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '@/services/api/system'
import { useNotificationStore } from '@/stores/notificationStore'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatTimeAgo } from '@/utils/formatters'

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { markAllAsRead: markLocalAllRead } = useNotificationStore()

  const { data: items = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['persistent-notifications'],
    queryFn: () => getNotificationsApi(100),
    refetchInterval: 8000,
  })

  const markOneMutation = useMutation({
    mutationFn: (id: number) => markNotificationReadApi(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['persistent-notifications'] }),
  })

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsReadApi(),
    onSuccess: () => {
      markLocalAllRead()
      queryClient.invalidateQueries({ queryKey: ['persistent-notifications'] })
    },
  })

  const unreadCount = items.filter((n) => !n.is_read).length

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-aurora-cyan">
              Operations
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-xs text-text-secondary">Alert Inbox</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary font-display flex items-center gap-3 mt-1">
            <Bell className="w-6 h-6 text-aurora-cyan" />
            Notifications &amp; Security Alerts
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Persisted critical threat alerts, containment notices, and system telemetry notifications ({unreadCount} unread)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={unreadCount === 0 || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
            icon={<CheckCheck className="w-3.5 h-3.5" />}
          >
            Mark All Read
          </Button>
        </div>
      </div>

      {isError && (
        <Card className="p-4 border border-crimson-threat/40 bg-crimson-threat/5 flex items-center justify-between">
          <span className="text-xs text-crimson-threat flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {(error as Error)?.message || 'Unable to load notifications.'}
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      )}

      <Card className="p-4 space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-text-tertiary">
            No persistent security notifications recorded yet.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                item.is_read
                  ? 'bg-canvas-primary border-border-subtle opacity-80'
                  : 'bg-canvas-elevated border-border-strong shadow-sm'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      item.severity === 'critical'
                        ? 'danger'
                        : item.severity === 'warning'
                        ? 'warning'
                        : 'info'
                    }
                    className="text-[10px] uppercase font-mono"
                  >
                    {item.severity}
                  </Badge>
                  <span className="text-xs font-semibold text-text-primary">{item.title}</span>
                  {!item.is_read && (
                    <span className="w-2 h-2 rounded-full bg-aurora-cyan" title="Unread" />
                  )}
                </div>
                <p className="text-xs text-text-secondary">{item.message}</p>
                <div className="text-[10px] font-mono text-text-tertiary">
                  {item.created_at ? formatTimeAgo(item.created_at) : 'Recently'} · {item.category}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.incident_id && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<ExternalLink className="w-3 h-3" />}
                    onClick={() => {
                      if (!item.is_read) markOneMutation.mutate(item.id)
                      navigate(`/app/incidents/${item.incident_id}`)
                    }}
                  >
                    Incident #{item.incident_id}
                  </Button>
                )}
                {!item.is_read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => markOneMutation.mutate(item.id)}
                  >
                    Mark Read
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  )
}

export default NotificationsPage
