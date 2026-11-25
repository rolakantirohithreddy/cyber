import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bot, BrainCircuit, BookOpen } from 'lucide-react'
import { AgentIntelligencePage } from './AgentIntelligencePage'
import { ModelIntelligencePage } from '@/features/model/ModelIntelligencePage'
import { ThreatKnowledgePage } from '@/features/knowledge/ThreatKnowledgePage'
import { PageIntroBanner, GlossaryTerm } from '@/components/ui/GlossaryTerm'
import { cn } from '@/utils/cn'

type AITab = 'agents' | 'models' | 'knowledge'

export const AIIntelligencePage: React.FC<{ initialTab?: AITab }> = ({ initialTab = 'agents' }) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab') as AITab | null
  const [activeTab, setActiveTab] = useState<AITab>(
    urlTab && ['agents', 'models', 'knowledge'].includes(urlTab) ? urlTab : initialTab
  )

  useEffect(() => {
    if (urlTab && ['agents', 'models', 'knowledge'].includes(urlTab)) {
      setActiveTab(urlTab)
    } else {
      setActiveTab(initialTab)
    }
  }, [urlTab, initialTab])

  const switchTab = (tab: AITab) => {
    setActiveTab(tab)
    setSearchParams(tab === 'agents' ? {} : { tab })
  }

  return (
    <div className="space-y-5 max-w-[1720px] mx-auto">
      <PageIntroBanner
        title="AI Intelligence"
        dataKind="mixed"
        safetyNote="Informational & explainability workspace (does not modify firewall rules)"
        description="Understand how KRONOS reaches every security verdict — inspect the 6 reasoning steps (Agents), the two-stage XGBoost traffic classifiers (Models), and the MITRE/NIST Threat Knowledge library."
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <GlossaryTerm termKey="xgboost" label="XGBoost" />
          <span>·</span>
          <GlossaryTerm termKey="agent execution" label="Agent Execution" />
          <span>·</span>
          <GlossaryTerm termKey="rag" label="RAG" />
        </div>
      </PageIntroBanner>

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3" role="tablist" aria-label="AI Intelligence tabs">
        {[
          { id: 'agents' as const, label: 'Agents (6-Step Reasoning)', icon: Bot },
          { id: 'models' as const, label: 'Models (XGBoost & 39 Signals)', icon: BrainCircuit },
          { id: 'knowledge' as const, label: 'Threat Knowledge (MITRE / NIST)', icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors',
                active
                  ? 'bg-violet-intelligence/12 border-violet-intelligence text-violet-intelligence font-semibold'
                  : 'bg-canvas-primary border-border-subtle text-text-secondary hover:text-text-primary'
              )}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      {activeTab === 'agents' && <AgentIntelligencePage />}
      {activeTab === 'models' && <ModelIntelligencePage />}
      {activeTab === 'knowledge' && <ThreatKnowledgePage />}
    </div>
  )
}

export default AIIntelligencePage
