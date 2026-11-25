import { describe, it, expect, beforeEach } from 'vitest'
import { useNotificationStore } from '@/stores/notificationStore'
import { useThemeStore } from '@/stores/themeStore'

describe('Zustand Stores Unit Tests', () => {
  beforeEach(() => {
    localStorage.clear()
    useNotificationStore.getState().clearAll()
  })

  it('adds and clears in-app notifications', () => {
    const store = useNotificationStore.getState()
    expect(store.notifications.length).toBe(0)

    store.addNotification({
      title: 'SYN Flood Flagged',
      message: 'Source 192.168.1.50 exceeded threshold',
      level: 'critical',
    })

    const updated = useNotificationStore.getState()
    expect(updated.notifications.length).toBe(1)
    expect(updated.notifications[0].title).toBe('SYN Flood Flagged')
    expect(updated.unreadCount).toBe(1)

    updated.markAllAsRead()
    expect(useNotificationStore.getState().unreadCount).toBe(0)
  })

  it('manages theme modes and persistence', () => {
    const themeStore = useThemeStore.getState()
    themeStore.setTheme('dark')
    expect(useThemeStore.getState().theme).toBe('dark')
    expect(localStorage.getItem('kronos-theme')).toBe('dark')

    themeStore.toggleTheme()
    expect(useThemeStore.getState().theme).toBe('light')
    expect(localStorage.getItem('kronos-theme')).toBe('light')
  })
})