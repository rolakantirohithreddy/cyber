import React, { useState, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopCommandBar } from './TopCommandBar'
import { CommandPalette } from './CommandPalette'
import { NotificationCenter } from './NotificationCenter'
import { FloatingAssistant } from '@/features/assistant/FloatingAssistant'
import { realtimeManager } from '@/services/realtime/eventManager'
import { useQueryClient } from '@tanstack/react-query'
import { useNotificationStore } from '@/stores/notificationStore'
import { getNotificationsApi } from '@/services/api/system'

export const AppShell: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const queryClient = useQueryClient()
  const { addNotification, syncFromBackend } = useNotificationStore()

  useEffect(() => {
    getNotificationsApi(40)
      .then((records) => syncFromBackend(records))
      .catch(() => {})
  }, [syncFromBackend])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    const unsubscribe = realtimeManager.subscribe('all', (event) => {
      if (event.event_type === 'incident') {
        queryClient.invalidateQueries({ queryKey: ['incidents'] })
        queryClient.invalidateQueries({ queryKey: ['traffic-timeline'] })
        queryClient.invalidateQueries({ queryKey: ['traffic-analytics'] })
        queryClient.invalidateQueries({ queryKey: ['persistent-notifications'] })

        const incId = event.data?.incident_id ?? event.data?.id
        addNotification({
          incidentId: incId,
          title: `Threat Detected: ${event.data?.attack_type || 'Attack Flow'}`,
          message: `Source: ${event.data?.source_ip || 'Unknown'} | Risk: ${event.data?.risk_label || 'High'} (${Math.round(Number(event.data?.risk_score || 0))}/100)`,
          level: Number(event.data?.risk_score || 0) >= 80 ? 'critical' : 'warning',
          link: incId ? `/app/incidents/${incId}` : undefined,
        })
      } else if (event.event_type === 'mitigation') {
        queryClient.invalidateQueries({ queryKey: ['incidents'] })
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] })
        addNotification({
          title: event.raw_event_type === 'mitigation_rolled_back' ? 'Mitigation Rolled Back' : 'Mitigation Applied',
          message: `Target: ${event.data?.source_ip || event.data?.target || 'endpoint'}`,
          level: 'success',
        })
      } else if (event.event_type === 'traffic') {
        queryClient.invalidateQueries({ queryKey: ['traffic-timeline'] })
        queryClient.invalidateQueries({ queryKey: ['monitoring-status'] })
      } else if (event.event_type === 'lab_status') {
        queryClient.invalidateQueries({ queryKey: ['lab-session'] })
      } else if (event.event_type === 'replay_progress' || event.event_type === 'replay_status') {
        queryClient.invalidateQueries({ queryKey: ['replay-status'] })
      }
    })

    return () => {
      unsubscribe()
    }
  }, [queryClient, addNotification])

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <TopCommandBar
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onToggleNotifications={() => setNotificationsOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-canvas">
          <Outlet />
        </main>
      </div>

      <CommandPalette isOpen={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
      <NotificationCenter isOpen={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <FloatingAssistant />
    </div>
  )
}
