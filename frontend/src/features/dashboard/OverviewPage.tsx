import React, { useState } from 'react'
import { LayoutDashboard, Activity } from 'lucide-react'
import { CommandCenterPage } from './CommandCenterPage'
import { SystemVitalsPage } from '@/features/vitals/SystemVitalsPage'
import { cn } from '@/utils/cn'

interface OverviewPageProps {
  defaultTab?: 'summary' | 'vitals'
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ defaultTab = 'summary' }) => {
  const [tab, setTab] = useState<'summary' | 'vitals'>(defaultTab)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Overview sections"
          className="inline-flex p-1.5 rounded-2xl bg-canvas-primary border border-border-subtle shadow-sm w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'summary'}
            onClick={() => setTab('summary')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
              tab === 'summary'
                ? 'kronos-btn-primary text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <LayoutDashboard className="w-4 h-4" />
            Summary Dashboard
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'vitals'}
            onClick={() => setTab('vitals')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
              tab === 'vitals'
                ? 'kronos-btn-primary text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            <Activity className="w-4 h-4" />
            System Vitals
          </button>
        </div>
      </div>

      {tab === 'summary' ? <CommandCenterPage /> : <SystemVitalsPage />}
    </div>
  )
}
export default OverviewPage
