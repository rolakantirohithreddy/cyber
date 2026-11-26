import { create } from 'zustand'
import type { PersistentNotification } from '@/services/api/system'

export interface InAppNotification {
  id: string
  backendId?: number
  incidentId?: number | null
  title: string
  message: string
  level: 'critical' | 'warning' | 'info' | 'success'
  timestamp: string
  read: boolean
  link?: string
  attackType?: string
  sourceIp?: string
  confidence?: number
  source?: string
  severityLabel?: string
}

export interface ToastItem {
  id: string
  title: string
  message: string
  type: 'success' | 'danger' | 'warning' | 'info'
  attackType?: string
  sourceIp?: string
  confidence?: number
  severityLabel?: string
  source?: string
  timestamp?: string
  incidentId?: number | null
  link?: string
}

interface NotificationState {
  notifications: InAppNotification[]
  toasts: ToastItem[]
  unreadCount: number
  syncFromBackend: (records: PersistentNotification[]) => void
  addNotification: (item: Omit<InAppNotification, 'id' | 'timestamp' | 'read'> & { timestamp?: string }) => void
  addToast: (item: Omit<ToastItem, 'id'>) => void
  removeToast: (id: string) => void
  markAllAsRead: () => void
  dismissNotification: (id: string) => void
  clearAll: () => void
}

function mapSeverity(severity?: string): InAppNotification['level'] {
  const s = (severity || '').toLowerCase()
  if (s === 'critical' || s === 'high' || s === 'danger') return 'critical'
  if (s === 'warning' || s === 'medium') return 'warning'
  if (s === 'success') return 'success'
  return 'info'
}

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],
  toasts: [],
  unreadCount: 0,

  syncFromBackend: (records) => {
    const mapped: InAppNotification[] = records.map((r) => ({
      id: `db-${r.id}`,
      backendId: r.id,
      incidentId: r.incident_id,
      title: r.title,
      message: r.message,
      level: mapSeverity(r.severity),
      severityLabel: r.severity,
      timestamp: r.created_at || new Date().toISOString(),
      read: Boolean(r.is_read),
      link: r.incident_id ? `/app/incidents/${r.incident_id}` : undefined,
    }))
    set((state) => {
      const seenIncidentIds = new Set(mapped.map((m) => m.incidentId).filter(Boolean))
      const liveOnly = state.notifications.filter(
        (n) => !n.backendId && (!n.incidentId || !seenIncidentIds.has(n.incidentId))
      )
      const combined = [...liveOnly, ...mapped].slice(0, 60)
      return {
        notifications: combined,
        unreadCount: combined.filter((n) => !n.read).length,
      }
    })
  },

  addNotification: (item) => {
    const newItem: InAppNotification = {
      ...item,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: item.timestamp || new Date().toISOString(),
      read: false,
    }
    set((state) => {
      if (
        item.incidentId &&
        state.notifications.some((existing) => existing.incidentId === item.incidentId)
      ) {
        return state
      }
      const updated = [newItem, ...state.notifications].slice(0, 60)
      return {
        notifications: updated,
        unreadCount: updated.filter((n) => !n.read).length,
      }
    })
  },

  addToast: (item) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
    const newToast: ToastItem = { ...item, id }
    set((state) => ({
      toasts: [...state.toasts, newToast].slice(-4),
    }))

    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }))
    }, 6500)
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }))
  },

  markAllAsRead: () => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
      unreadCount: 0,
    }))
  },

  dismissNotification: (id) => {
    set((state) => {
      const updated = state.notifications.filter((n) => n.id !== id)
      return {
        notifications: updated,
        unreadCount: updated.filter((n) => !n.read).length,
      }
    })
  },

  clearAll: () => {
    set({ notifications: [], unreadCount: 0 })
  },
}))
