import React, { useState } from 'react'
import { BrainCircuit, Layers, BookOpen } from 'lucide-react'
import { AgentIntelligencePage } from '@/features/agents/AgentIntelligencePage'
import { ModelIntelligencePage } from '@/features/models/ModelIntelligencePage'
import { ThreatKnowledgePage } from '@/features/knowledge/ThreatKnowledgePage'
import { RouteErrorBoundary } from '@/components/ui/ErrorBoundary'
import { cn } from '@/utils/cn'

interface AIIntelligencePageProps {
  defaultTab?: 'agents' | 'models' | 'knowledge'
}

export const AIIntelligencePage: React.FC<AIIntelligencePageProps> = ({
  defaultTab = 'agents',
}) => {
  const [tab, setTab] = useState<'agents' | 'models' | 'knowledge'>(defaultTab)

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="AI Intelligence modules"
        className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-canvas-primary border border-border-subtle shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'agents'}
          onClick={() => setTab('agents')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'agents'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <BrainCircuit className="w-4 h-4" />
          6-Agent Intelligence
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'models'}
          onClick={() => setTab('models')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'models'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <Layers className="w-4 h-4" />
          Two-Stage XGBoost
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'knowledge'}
          onClick={() => setTab('knowledge')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all',
            tab === 'knowledge'
              ? 'kronos-btn-primary text-white shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          <BookOpen className="w-4 h-4" />
          Threat Knowledge
        </button>
      </div>

      <RouteErrorBoundary sectionName="AI Intelligence">
        {tab === 'agents' ? (
          <AgentIntelligencePage />
        ) : tab === 'models' ? (
          <ModelIntelligencePage />
        ) : (
          <ThreatKnowledgePage />
        )}
      </RouteErrorBoundary>
    </div>
  )
}
export default AIIntelligencePage
