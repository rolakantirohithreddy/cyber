import React, { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  ExternalLink,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useThemeStore } from '@/stores/themeStore'
import { useNotificationStore } from '@/stores/notificationStore'
import { realtimeManager, type ConnectionState } from '@/services/realtime/eventManager'
import { cn } from '@/utils/cn'

interface TopCommandBarProps {
  onOpenCommandPalette: () => void
  onOpenNotifications: () => void
  onOpenMobileMenu: () => void
}

const ROUTE_TITLES: Array<{ match: (p: string) => boolean; title: string; subtitle: string }> = [
  { match: (p) => p === '/app', title: 'Security Overview', subtitle: 'Plain-language network health, recent threats & vitals' },
  { match: (p) => p.startsWith('/app/network'), title: 'Network & Devices', subtitle: 'Connected IoT hardware, remote links & visual map' },
  { match: (p) => p.startsWith('/app/monitoring'), title: 'Live Monitoring', subtitle: 'Real-time packet inspection and flow telemetry' },
  { match: (p) => p.startsWith('/app/incidents'), title: 'Threats & Incidents', subtitle: 'AI detection evidence, TreeSHAP drivers & investigation' },
  { match: (p) => p.startsWith('/app/response'), title: 'Response Center', subtitle: 'Guarded containment approvals, firewall status & rollback' },
  { match: (p) => p.startsWith('/app/ai'), title: 'AI Intelligence', subtitle: 'Six coordinated agents, Two-Stage XGBoost & Threat KB' },
  { match: (p) => p.startsWith('/app/reports'), title: 'Reports & History', subtitle: 'Incident history exports, session PDFs & audit trail' },
  { match: (p) => p.startsWith('/app/lab'), title: 'Virtual Camera Lab', subtitle: 'Isolated IP security camera & allowlisted test terminal' },
  { match: (p) => p.startsWith('/app/replay'), title: 'Dataset Replay', subtitle: 'Labeled CICIoT2023 verification playback' },
  { match: (p) => p.startsWith('/app/pcap'), title: 'PCAP Analyzer', subtitle: 'Offline packet capture flow inspection' },
  { match: (p) => p.startsWith('/app/settings'), title: 'Workspace Settings', subtitle: 'Appearance, security thresholds & admin policy' },
  { match: (p) => p.startsWith('/app/profile'), title: 'Account Profile', subtitle: 'Operator identity & password management' },
  { match: (p) => p.startsWith('/app/assistant'), title: 'AI Security Assistant', subtitle: 'Conversational guidance over real KRONOS context' },
  { match: (p) => p.startsWith('/app/notifications'), title: 'Notification Feed', subtitle: 'Persistent security alerts and triage queue' },
]

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  onOpenCommandPalette,
  onOpenNotifications,
  onOpenMobileMenu,
}) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const { resolvedTheme, toggleTheme } = useThemeStore()
  const unreadCount = useNotificationStore((s) => s.unreadCount)

  const [connState, setConnState] = useState<ConnectionState>(realtimeManager.getState())
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return realtimeManager.onStateChange(setConnState)
  }, [])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const routeInfo =
    ROUTE_TITLES.find((r) => r.match(location.pathname)) || ROUTE_TITLES[0]

  const initials = (user?.full_name || user?.email || 'K')
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="sticky top-0 z-30 h-16 bg-canvas-primary/90 backdrop-blur-md border-b border-border-subtle px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile Sidebar Toggle + Current Page Heading */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation sidebar"
          className="lg:hidden p-2 rounded-xl border border-border-subtle bg-canvas-secondary text-text-primary hover:bg-canvas-elevated"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-display text-base sm:text-lg font-extrabold text-text-primary truncate leading-tight">
            {routeInfo.title}
          </h1>
          <p className="hidden sm:block text-xs text-text-secondary truncate">
            {routeInfo.subtitle}
          </p>
        </div>
      </div>

      {/* Right Controls: Search Command, SSE Pill, Theme Switch, Bell, Account */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden md:inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-canvas-secondary border border-border-subtle hover:border-border-strong text-xs text-text-secondary hover:text-text-primary transition-colors"
        >
          <Search className="w-3.5 h-3.5 text-text-muted" />
          <span>Quick jump...</span>
          <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-canvas-primary border border-border-subtle text-[10px] font-mono text-text-muted">
            <Command className="w-2.5 h-2.5" />K
          </kbd>
        </button>

        {/* SSE Connection Status Indicator */}
        <div
          className={cn(
            'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border',
            connState === 'connected'
              ? 'bg-prism-mint/16 text-emerald-signal border-prism-mint/35'
              : connState === 'connecting' || connState === 'reconnecting'
              ? 'bg-prism-peach/22 text-amber-warning border-prism-peach/45'
              : 'bg-canvas-secondary text-text-secondary border-border-subtle'
          )}
          title={`Real-time event stream: ${connState}`}
        >
          <span
            className={cn(
              'w-2 h-2 rounded-full',
              connState === 'connected'
                ? 'bg-prism-mint'
                : connState === 'connecting' || connState === 'reconnecting'
                ? 'bg-prism-peach animate-pulse'
                : 'bg-text-muted'
            )}
          />
          <span className="capitalize">{connState === 'connected' ? 'Live' : connState}</span>
        </div>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'PRISM Light' : 'PRISM Dark'} theme`}
          className="p-2 rounded-xl border border-border-subtle bg-canvas-secondary hover:border-border-strong text-text-secondary hover:text-text-primary transition-colors"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4 text-prism-peach" />
          ) : (
            <Moon className="w-4 h-4 text-violet-intelligence" />
          )}
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={`Open notifications (${unreadCount} unread)`}
          className="relative p-2 rounded-xl border border-border-subtle bg-canvas-secondary hover:border-border-strong text-text-secondary hover:text-text-primary transition-colors"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-crimson-threat text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Account Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-border-subtle bg-canvas-secondary hover:border-border-strong transition-colors"
          >
            <span className="w-7 h-7 rounded-lg kronos-btn-primary text-white text-xs font-bold flex items-center justify-center shrink-0">
              {initials}
            </span>
            <div className="hidden xl:block text-left max-w-[130px]">
              <p className="text-xs font-bold text-text-primary truncate leading-none">
                {user?.full_name || user?.email?.split('@')[0] || 'Operator'}
              </p>
              <p className="text-[10px] text-text-secondary capitalize mt-0.5">
                {user?.role || 'viewer'}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-canvas-primary border border-border-subtle shadow-prism-float p-2 z-50 space-y-1">
              <div className="px-3 py-2 border-b border-border-subtle">
                <p className="text-xs font-bold text-text-primary truncate">{user?.email}</p>
                <p className="text-[11px] text-text-secondary capitalize">Role: {user?.role}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/app/profile')
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-primary hover:bg-canvas-secondary transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5 text-violet-intelligence" />
                Account Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/app/settings')
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-primary hover:bg-canvas-secondary transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-prism-mint" />
                Settings &amp; Policy
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/')
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-text-primary hover:bg-canvas-secondary transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-prism-blue" />
                Public Homepage
              </button>
              <div className="pt-1 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    logout()
                    navigate('/')
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-crimson-threat hover:bg-crimson-threat/10 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
