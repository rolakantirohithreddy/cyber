import React, { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Radio,
  User as UserIcon,
  Shield,
  Settings,
  Menu,
  Bot,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useThemeStore } from '@/stores/themeStore'
import { useNotificationStore } from '@/stores/notificationStore'
import { realtimeManager, type ConnectionState } from '@/services/realtime/eventManager'
import { useQuery } from '@tanstack/react-query'
import { getMonitoringStatusApi } from '@/services/api/monitoring'

interface TopCommandBarProps {
  onOpenCommandPalette: () => void
  onToggleNotifications: () => void
  onOpenMobileMenu: () => void
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  onOpenCommandPalette,
  onToggleNotifications,
  onOpenMobileMenu,
}) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const { resolvedTheme, toggleTheme } = useThemeStore()
  const { unreadCount } = useNotificationStore()

  const [realtimeState, setRealtimeState] = useState<ConnectionState>(realtimeManager.getState())
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    return realtimeManager.onStateChange(setRealtimeState)
  }, [])

  const { data: monitoringStatus } = useQuery({
    queryKey: ['monitoring-status'],
    queryFn: getMonitoringStatusApi,
    refetchInterval: 8000,
  })

  const pageTitle = (() => {
    const path = location.pathname
    if (path === '/' || path === '/app') return 'Overview'
    if (path.includes('/vitals') || path.includes('/diagnostics') || path.includes('/notifications')) return 'Overview'
    if (path.includes('/network') || path.includes('/topology') || path.includes('/devices')) return 'Network'
    if (path.includes('/monitoring')) return 'Live Monitoring'
    if (path.includes('/incidents')) return 'Threats & Incidents'
    if (path.includes('/response')) return 'Response Center'
    if (path.includes('/ai') || path.includes('/agents') || path.includes('/model') || path.includes('/knowledge')) {
      return 'AI Intelligence'
    }
    if (path.includes('/reports') || path.includes('/logs')) return 'Reports & History'
    if (path.includes('/settings') || path.includes('/profile')) return 'Settings'
    if (path.includes('/assistant')) return 'AI Assistant'
    if (path.includes('/lab')) return 'Developer Tools · Virtual IoT Lab'
    if (path.includes('/replay')) return 'Developer Tools · Dataset Replay'
    if (path.includes('/pcap')) return 'Developer Tools · PCAP Analyzer'
    if (path.includes('/presentation')) return 'Developer Tools · Demo Walkthrough'
    return 'Overview'
  })()

  return (
    <header className="h-16 px-4 sm:px-6 border-b border-border-subtle bg-canvas-primary/90 backdrop-blur-md flex items-center justify-between gap-3 select-none z-20 shrink-0">
      {/* Left: Mobile drawer button + Page Title & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg border border-border-subtle bg-canvas-secondary text-text-secondary hover:text-text-primary"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="font-display text-sm sm:text-base font-semibold text-text-primary truncate">
            {pageTitle}
          </h1>
          <span className="hidden sm:inline text-border-strong text-sm">/</span>
          <span className="hidden sm:inline text-xs font-mono text-text-muted">KRONOS</span>
        </div>
      </div>

      {/* Middle: Search Command Palette */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg border border-border-subtle bg-canvas-secondary/80 hover:border-violet-intelligence/50 text-text-muted hover:text-text-primary transition-all text-xs w-64 justify-between"
      >
        <div className="flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-text-muted" />
          <span>Search pages or commands...</span>
        </div>
        <kbd className="font-mono text-[10px] bg-canvas-elevated px-1.5 py-0.5 rounded border border-border-subtle text-text-secondary">
          Ctrl+K
        </kbd>
      </button>

      {/* Right Actions */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {monitoringStatus?.active && (
          <button
            type="button"
            onClick={() => navigate('/app/monitoring')}
            className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-electric/10 border border-cyan-electric/30 text-cyan-electric text-xs font-mono"
            title={`Active capture targeting ${monitoringStatus.target_ip}`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>LIVE: {monitoringStatus.target_ip}</span>
          </button>
        )}

        {/* Real-time status dot */}
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border border-border-subtle bg-canvas-secondary"
          title={`Real-time event stream: ${realtimeState}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              realtimeState === 'connected'
                ? 'bg-emerald-signal animate-pulse'
                : realtimeState === 'reconnecting'
                ? 'bg-amber-warning animate-ping'
                : 'bg-text-muted'
            }`}
          />
          <span className="text-[11px] text-text-secondary hidden lg:inline">
            {realtimeState === 'connected' ? 'LIVE' : realtimeState.toUpperCase()}
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate('/app/assistant')}
          className="p-2 rounded-lg border border-border-subtle hover:bg-canvas-elevated text-text-secondary hover:text-text-primary transition-colors"
          title="Open AI Security Assistant"
          aria-label="Open AI Security Assistant"
        >
          <Bot className="w-4 h-4 text-violet-intelligence" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-border-subtle hover:bg-canvas-elevated text-text-secondary hover:text-text-primary transition-colors"
          title={`Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme`}
          aria-label="Toggle theme"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-warning" />
          ) : (
            <Moon className="w-4 h-4 text-violet-intelligence" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleNotifications}
          className="relative p-2 rounded-lg border border-border-subtle hover:bg-canvas-elevated text-text-secondary hover:text-text-primary transition-colors"
          aria-label="View notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-crimson-threat text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* User Account Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen(!profileOpen)}
            aria-label="Account menu"
            className="flex items-center gap-2 p-1 rounded-lg border border-border-subtle hover:bg-canvas-elevated transition-colors"
          >
            <div className="w-7 h-7 rounded-md bg-violet-intelligence/15 border border-violet-intelligence/30 flex items-center justify-center text-xs font-mono font-bold text-violet-intelligence">
              {user?.email?.charAt(0).toUpperCase() || 'K'}
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-xl bg-canvas-primary border border-border-strong shadow-panel p-2 z-50">
              <div className="px-3 py-2 border-b border-border-subtle">
                <p className="text-xs font-semibold text-text-primary truncate">{user?.email || 'Operator'}</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <Shield className="w-3 h-3 text-violet-intelligence" />
                  <span className="text-[10px] font-mono uppercase text-violet-intelligence tracking-wider">
                    Role: {user?.role || 'viewer'}
                  </span>
                </div>
              </div>

              <div className="py-1 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/app/settings?tab=profile')
                    setProfileOpen(false)
                  }}
                  className="w-full text-left px-3 py-2 text-text-secondary hover:text-text-primary hover:bg-canvas-secondary rounded-lg flex items-center gap-2"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>Profile &amp; Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/app?tab=notifications')
                    setProfileOpen(false)
                  }}
                  className="w-full text-left px-3 py-2 text-text-secondary hover:text-text-primary hover:bg-canvas-secondary rounded-lg flex items-center gap-2"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Notifications</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/app/settings')
                    setProfileOpen(false)
                  }}
                  className="w-full text-left px-3 py-2 text-text-secondary hover:text-text-primary hover:bg-canvas-secondary rounded-lg flex items-center gap-2"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout()
                    setProfileOpen(false)
                    navigate('/login')
                  }}
                  className="w-full text-left px-3 py-2 text-crimson-threat hover:bg-crimson-threat/10 rounded-lg flex items-center gap-2 mt-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
