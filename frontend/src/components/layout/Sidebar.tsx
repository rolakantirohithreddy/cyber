import React, { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard,
  Network,
  Radio,
  ShieldAlert,
  LifeBuoy,
  BrainCircuit,
  FileText,
  Settings,
  FlaskConical,
  PlaySquare,
  FileCode2,
  Presentation,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
} from 'lucide-react'
import { KronosLogo } from '@/assets/brand/KronosLogo'
import { KronosSymbol } from '@/assets/brand/KronosSymbol'
import { useAuthStore } from '@/stores/authStore'
import { getLabAvailabilityApi } from '@/services/api/system'
import { cn } from '@/utils/cn'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

interface NavItem {
  name: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  matchPrefix?: string
}

const PRIMARY_MODULES: NavItem[] = [
  { name: 'Overview', to: '/app', icon: LayoutDashboard },
  { name: 'Network', to: '/app/network', icon: Network },
  { name: 'Live Monitoring', to: '/app/monitoring', icon: Radio },
  { name: 'Threats & Incidents', to: '/app/incidents', icon: ShieldAlert },
  { name: 'Response Center', to: '/app/response', icon: LifeBuoy },
  { name: 'AI Intelligence', to: '/app/ai', icon: BrainCircuit },
  { name: 'Reports & History', to: '/app/reports', icon: FileText },
  { name: 'Settings', to: '/app/settings', icon: Settings },
]

const DEV_LAB_ITEMS: NavItem[] = [
  { name: 'Virtual IoT Lab', to: '/app/lab', icon: FlaskConical },
  { name: 'Dataset Replay', to: '/app/replay', icon: PlaySquare },
  { name: 'PCAP Analyzer', to: '/app/pcap', icon: FileCode2 },
  { name: 'Demo Walkthrough', to: '/app/presentation', icon: Presentation },
]

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const { user, token } = useAuthStore()
  const [devToolsOpen, setDevToolsOpen] = useState(false)

  const userRole = (user?.role || 'viewer').toLowerCase()
  const isRoleEligible = userRole === 'admin' || userRole === 'analyst'

  const { data: labAvailability } = useQuery({
    queryKey: ['lab-availability'],
    queryFn: getLabAvailabilityApi,
    enabled: Boolean(token && isRoleEligible),
    staleTime: 10000,
  })

  const showDeveloperTools = Boolean(isRoleEligible && labAvailability?.authorized)

  const navContent = (isMobileDrawer: boolean) => {
    const isNarrow = !isMobileDrawer && collapsed
    return (
      <div className="flex flex-col h-full bg-canvas-primary border-r border-border-subtle select-none">
        {/* Brand Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-border-subtle/70 shrink-0">
          {isNarrow ? (
            <div className="mx-auto" title="KRONOS Security Console">
              <KronosSymbol size={28} />
            </div>
          ) : (
            <KronosLogo symbolSize={28} showSubtitle={true} />
          )}
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg border border-border-subtle text-text-secondary hover:text-text-primary"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 8 Primary Security Modules */}
        <nav aria-label="Primary security modules" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1.5">
          {!isNarrow && (
            <div className="px-3 pb-1 text-[10px] font-mono uppercase tracking-wider text-text-muted">
              Security Console
            </div>
          )}

          {PRIMARY_MODULES.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app'}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                title={isNarrow ? item.name : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium transition-all group',
                    isActive
                      ? 'bg-violet-intelligence/12 text-violet-intelligence border border-violet-intelligence/30 font-semibold shadow-sm'
                      : 'text-text-secondary hover:text-text-primary hover:bg-canvas-secondary',
                    isNarrow && 'justify-center px-0'
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-105" />
                {!isNarrow && <span className="flex-1 truncate">{item.name}</span>}
              </NavLink>
            )
          })}

          {/* Hidden & Collapsed Developer Tools / Research Lab (Authorized + Admin Enabled Only) */}
          {showDeveloperTools && (
            <div className="pt-4 mt-4 border-t border-border-subtle/70">
              <button
                type="button"
                onClick={() => setDevToolsOpen((v) => !v)}
                aria-expanded={devToolsOpen}
                title={isNarrow ? 'Developer Tools & Research Lab' : undefined}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-text-muted hover:text-text-primary hover:bg-canvas-secondary transition-colors',
                  isNarrow && 'justify-center px-0'
                )}
              >
                <FlaskConical className="w-4 h-4 shrink-0 text-violet-intelligence" />
                {!isNarrow && (
                  <>
                    <span className="flex-1 text-left truncate">Developer Tools</span>
                    <ChevronDown
                      className={cn('w-3.5 h-3.5 transition-transform', devToolsOpen && 'rotate-180')}
                    />
                  </>
                )}
              </button>

              {(devToolsOpen || isNarrow) && devToolsOpen && (
                <div className="mt-1 space-y-1 pl-2">
                  {DEV_LAB_ITEMS.map((item) => {
                    const Icon = item.icon
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={isMobileDrawer ? onCloseMobile : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                            isActive
                              ? 'bg-cyan-electric/10 text-cyan-electric border border-cyan-electric/30 font-semibold'
                              : 'text-text-secondary hover:text-text-primary hover:bg-canvas-secondary'
                          )
                        }
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </NavLink>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Collapse Footer (Desktop only) */}
        {!isMobileDrawer && (
          <div className="p-3 border-t border-border-subtle/70 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex items-center justify-center w-full py-1.5 rounded-lg hover:bg-canvas-secondary text-text-muted hover:text-text-primary transition-colors text-xs font-mono"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <div className="flex items-center gap-2">
                  <ChevronLeft className="w-4 h-4" />
                  <span>Collapse</span>
                </div>
              )}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block relative h-screen transition-all duration-300 z-30 shrink-0',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        {navContent(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  )
}
