import React, { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LayoutDashboard, Activity, Bell, ShieldAlert } from 'lucide-react'
import { CommandCenterPage } from './CommandCenterPage'
import { SystemVitalsPage } from '@/features/vitals/SystemVitalsPage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { PageIntroBanner, GlossaryTerm } from '@/components/ui/GlossaryTerm'
import { cn } from '@/utils/cn'

type OverviewTab = 'summary' | 'vitals' | 'notifications'

export const OverviewPage: React.FC<{ initialTab?: OverviewTab }> = ({ initialTab = 'summary' }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const urlTab = searchParams.get('tab') as OverviewTab | null
  const [activeTab, setActiveTab] = useState<OverviewTab>(
    urlTab && ['summary', 'vitals', 'notifications'].includes(urlTab) ? urlTab : initialTab
  )

  useEffect(() => {
    if (urlTab && ['summary', 'vitals', 'notifications'].includes(urlTab)) {
      setActiveTab(urlTab)
    } else {
      setActiveTab(initialTab)
    }
  }, [urlTab, initialTab])

  const switchTab = (tab: OverviewTab) => {
    setActiveTab(tab)
    setSearchParams(tab === 'summary' ? {} : { tab })
  }

  const tabs: Array<{ id: OverviewTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'summary', label: 'Security Summary & Recent Attacks', icon: LayoutDashboard },
    { id: 'vitals', label: 'System Vitals & Health', icon: Activity },
    { id: 'notifications', label: 'Important Notifications', icon: Bell },
  ]

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="Security Overview"
        dataKind="mixed"
        safetyNote="Read-only summary (no network changes made here)"
        description="Shows your network protection health at a glance: monitored devices, recent threats scored with XGBoost, and live host readiness."
        nextAction="Click any detected threat to inspect its explanation, or open Live Monitoring to watch active traffic."
      >
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <GlossaryTerm termKey="risk score" label="What is Risk Score?" />
          <span>·</span>
          <GlossaryTerm termKey="network flow" label="Network Flow?" />
        </div>
      </PageIntroBanner>

      {/* Clean internal tabs combining Command Center, System Vitals & Notifications */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Overview sections">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
                  isActive
                    ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                    : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                )}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => navigate('/app/incidents')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-intelligence hover:underline"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Investigate All Threats &rarr;</span>
        </button>
      </div>

      {activeTab === 'summary' && <CommandCenterPage />}
      {activeTab === 'vitals' && <SystemVitalsPage />}
      {activeTab === 'notifications' && <NotificationsPage />}
    </div>
  )
}

export default OverviewPage
