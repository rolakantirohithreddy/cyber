import React from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, CheckCheck, Trash2, Bell, AlertTriangle, Info, AlertOctagon, ExternalLink } from 'lucide-react'
import { useNotificationStore } from '@/stores/notificationStore'
import { markAllNotificationsReadApi, markNotificationReadApi } from '@/services/api/system'
import { formatRelativeTime } from '@/utils/formatters'

interface NotificationCenterProps {
  isOpen: boolean
  onClose: () => void
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const { notifications, unreadCount, markAllAsRead, clearAll, dismissNotification } =
    useNotificationStore()

  const handleMarkAllRead = () => {
    markAllAsRead()
    markAllNotificationsReadApi().catch(() => {})
  }

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'critical':
        return <AlertOctagon className="w-4 h-4 text-crimson-threat" />
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-warning" />
      default:
        return <Info className="w-4 h-4 text-cyan-electric" />
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-obsidian-950/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Drawer Panel */}
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="w-screen max-w-md bg-canvas-primary border-l border-border-strong flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="p-4 border-b border-border-subtle flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-cyan-electric" />
                  <h3 className="font-display text-sm font-semibold text-text-primary">
                    Security Feed
                  </h3>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 bg-crimson-threat/20 text-crimson-threat border border-crimson-threat/30 rounded-full font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {notifications.length > 0 && (
                    <>
                      <button
                        onClick={handleMarkAllRead}
                        className="p-1.5 rounded hover:bg-canvas-elevated text-text-muted hover:text-text-primary transition-colors text-xs flex items-center gap-1"
                        title="Mark all as read"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          onClose()
                          navigate('/app/notifications')
                        }}
                        className="p-1.5 rounded hover:bg-canvas-elevated text-text-muted hover:text-cyan-electric transition-colors text-xs flex items-center gap-1"
                        title="Open full Notifications Inbox"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={clearAll}
                        className="p-1.5 rounded hover:bg-canvas-elevated text-text-muted hover:text-crimson-threat transition-colors text-xs flex items-center gap-1"
                        title="Clear all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={onClose}
                    className="p-1.5 rounded hover:bg-canvas-elevated text-text-muted hover:text-text-primary transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {notifications.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-text-muted">
                    <Bell className="w-8 h-8 stroke-[1] mb-2 text-text-muted/50" />
                    <p className="text-xs font-mono">No notifications in feed</p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-lg border transition-colors ${
                        item.read
                          ? 'bg-canvas-secondary/60 border-border-subtle/50 text-text-muted'
                          : 'bg-canvas-elevated border-border-strong text-text-primary shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {getLevelIcon(item.level)}
                          <h4 className="text-xs font-semibold text-text-primary">{item.title}</h4>
                        </div>
                        <button
                          onClick={() => dismissNotification(item.id)}
                          className="text-text-muted hover:text-text-primary p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">{item.message}</p>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-border-subtle/30 text-[10px] font-mono text-text-muted">
                        <span>{formatRelativeTime(item.timestamp)}</span>
                        <span className="uppercase text-[9px] tracking-wider">{item.level}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  )
}
