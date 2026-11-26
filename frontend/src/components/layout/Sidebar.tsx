import React, { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard,
  Network,
  Radio,
  ShieldAlert,
  ShieldCheck,
  BrainCircuit,
  FileText,
  Settings,
  User as UserIcon,
  Camera,
  PlaySquare,
  FileCode2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FlaskConical,
  ExternalLink,
  X,
} from 'lucide-react'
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

const PRIMARY_NAV = [
  { to: '/app', end: true, label: 'Overview', icon: LayoutDashboard },
  { to: '/app/network', label: 'Network', icon: Network },
  { to: '/app/monitoring', label: 'Live Monitoring', icon: Radio },
  { to: '/app/incidents', label: 'Threats & Incidents', icon: ShieldAlert },
  { to: '/app/response', label: 'Response Center', icon: ShieldCheck },
  { to: '/app/ai', label: 'AI Intelligence', icon: BrainCircuit },
  { to: '/app/reports', label: 'Reports & History', icon: FileText },
]

const DEVELOPER_NAV = [
  { to: '/app/lab', label: 'Virtual Camera Lab', icon: Camera },
  { to: '/app/replay', label: 'Dataset Replay', icon: PlaySquare },
  { to: '/app/pcap', label: 'PCAP Analyzer', icon: FileCode2 },
]

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const { user, token } = useAuthStore()
  const [devExpanded, setDevExpanded] = useState(false)

  const role = (user?.role || 'viewer').toLowerCase()
  const isRoleEligible = role === 'admin' || role === 'analyst'

  const { data: labAvailability } = useQuery({
    queryKey: ['lab-availability'],
    queryFn: getLabAvailabilityApi,
    enabled: Boolean(token && isRoleEligible),
    staleTime: 10000,
  })

  const showDeveloperTools = Boolean(isRoleEligible && labAvailability?.authorized)

  const renderNavLink = (
    item: { to: string; end?: boolean; label: string; icon: React.ComponentType<{ className?: string }> },
    compactLabel = false
  ) => {
    const Icon = item.icon
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={onCloseMobile}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            'group flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all duration-150 select-none',
            isActive
              ? 'bg-gradient-to-r from-[#7038F5] to-[#8657FF] text-white shadow-prism-violet font-semibold'
              : 'text-[#A1A0B8] hover:text-white hover:bg-[#232332]',
            collapsed && 'justify-center px-2',
            compactLabel && 'text-[13px] py-2'
          )
        }
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </NavLink>
    )
  }

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#191923] dark:bg-[#181824] text-[#F5F3FF] border-r border-[#2C2C3E] select-none">
      {/* Brand Header */}
      <div className={cn('h-16 px-4 flex items-center justify-between border-b border-[#2C2C3E] shrink-0', collapsed && 'justify-center px-2')}>
        <Link
          to="/app"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <KronosSymbol size={30} />
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-extrabold text-base tracking-tight text-white">
                  KRONOS
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#7038F5]/25 text-[#D8CAFF] border border-[#8657FF]/40">
                  PRISM
                </span>
              </div>
              <p className="text-[10px] text-[#A1A0B8] truncate">IoT Security Intelligence</p>
            </div>
          )}
        </Link>

        {onCloseMobile && mobileOpen ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-xl text-[#A1A0B8] hover:text-white hover:bg-[#232332]"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-xl text-[#A1A0B8] hover:text-white hover:bg-[#232332] transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Main Modules */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1.5">
          {!collapsed && (
            <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#76758F]">
              Security Console
            </p>
          )}
          <nav aria-label="Console modules" className="space-y-1">
            {PRIMARY_NAV.map((item) => renderNavLink(item))}
          </nav>
        </div>

        {/* Gated & Collapsed Developer Tools */}
        {showDeveloperTools && (
          <div className="pt-2 border-t border-[#2C2C3E] space-y-1.5">
            <button
              type="button"
              onClick={() => setDevExpanded((v) => !v)}
              aria-expanded={devExpanded}
              className={cn(
                'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold uppercase tracking-wider text-[#B6B5CC] hover:text-white hover:bg-[#232332] transition-colors',
                collapsed && 'justify-center px-2'
              )}
              title="Developer Tools"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FlaskConical className="w-4 h-4 text-[#8657FF] shrink-0" />
                {!collapsed && <span className="truncate">Developer Tools</span>}
              </span>
              {!collapsed && (
                <ChevronDown
                  className={cn('w-4 h-4 transition-transform duration-150', devExpanded && 'rotate-180')}
                />
              )}
            </button>

            {devExpanded && (
              <nav aria-label="Developer tools" className="space-y-1 pl-1">
                {DEVELOPER_NAV.map((item) => renderNavLink(item, true))}
              </nav>
            )}
          </div>
        )}
      </div>

      {/* Bottom Anchored Settings & Profile */}
      <div className="px-3 py-3 border-t border-[#2C2C3E] space-y-1 shrink-0 bg-[#15151E]">
        {renderNavLink({ to: '/app/settings', label: 'Settings', icon: Settings })}
        {renderNavLink({ to: '/app/profile', label: 'Profile', icon: UserIcon })}
        {!collapsed && (
          <Link
            to="/"
            onClick={onCloseMobile}
            className="flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-medium text-[#A1A0B8] hover:text-white hover:bg-[#232332] transition-colors"
          >
            <span>Public Homepage</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 h-screen sticky top-0',
          collapsed ? 'w-[76px]' : 'w-[258px]'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-[264px] max-w-[85vw] z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  )
}
