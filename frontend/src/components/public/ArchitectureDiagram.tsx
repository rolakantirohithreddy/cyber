import React, { useState } from 'react'
import {
  Camera,
  Radio,
  Cpu,
  BrainCircuit,
  BarChart3,
  Network,
  ShieldCheck,
  FileText,
  ArrowRight,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/utils/cn'

export interface ArchitectureStage {
  id: string
  step: number
  title: string
  shortLabel: string
  accent: string
  bgTint: string
  icon: React.ComponentType<{ className?: string }>
  plainEnglish: string
  technicalFact: string
}

const STAGES: ArchitectureStage[] = [
  {
    id: 'device',
    step: 1,
    title: 'IoT Device Endpoint',
    shortLabel: 'IoT Device',
    accent: '#7038F5',
    bgTint: 'rgba(112, 56, 245, 0.14)',
    icon: Camera,
    plainEnglish: 'Smart cameras, sensors, and connected endpoints send and receive normal network requests.',
    technicalFact: 'Supports LAN device fingerprinting, remote telemetry stations, and loopback laboratory devices.',
  },
  {
    id: 'monitoring',
    step: 2,
    title: 'Network Monitoring',
    shortLabel: 'Capture',
    accent: '#43AFE4',
    bgTint: 'rgba(67, 175, 228, 0.14)',
    icon: Radio,
    plainEnglish: 'KRONOS observes live packet headers without breaking device connections.',
    technicalFact: 'Uses Scapy and Npcap live interface capture alongside remote telemetry streams and PCAP inspection.',
  },
  {
    id: 'features',
    step: 3,
    title: 'Flow Feature Extraction',
    shortLabel: '39 Features',
    accent: '#50B5A4',
    bgTint: 'rgba(80, 181, 164, 0.14)',
    icon: Cpu,
    plainEnglish: 'Raw packet bursts are grouped into 39 clean traffic measurements such as packet rate and TCP flags.',
    technicalFact: 'Extracts the exact 39 CICIoT2023 feature vector expected by the detection scaler and classifiers.',
  },
  {
    id: 'xgboost',
    step: 4,
    title: 'Two-Stage XGBoost',
    shortLabel: 'XGBoost',
    accent: '#8657FF',
    bgTint: 'rgba(134, 87, 255, 0.14)',
    icon: BrainCircuit,
    plainEnglish: 'First checks whether traffic looks harmful; if suspicious, identifies the exact attack family.',
    technicalFact: 'Stage 1 binary detector followed by 33-class Stage 2 classifier trained on 3,839,370 CICIoT2023 rows.',
  },
  {
    id: 'shap',
    step: 5,
    title: 'TreeSHAP Explanation',
    shortLabel: 'TreeSHAP',
    accent: '#EF72C8',
    bgTint: 'rgba(239, 114, 200, 0.14)',
    icon: BarChart3,
    plainEnglish: 'Shows exactly which network measurements raised the alert instead of giving an unexplained score.',
    technicalFact: 'Computes deterministic per-feature SHAP values and baseline sigma deviations for every incident.',
  },
  {
    id: 'agents',
    step: 6,
    title: '6-Agent Intelligence',
    shortLabel: '6 Agents',
    accent: '#FFA477',
    bgTint: 'rgba(255, 164, 119, 0.2)',
    icon: Network,
    plainEnglish: 'Six specialist AI helpers gather evidence, weigh device risk, double-check safety rules, and write summaries.',
    technicalFact: 'RAG & Evidence run in parallel, followed sequentially by Risk, Mitigation, Validation, and Report agents.',
  },
  {
    id: 'mitigation',
    step: 7,
    title: 'Mitigation & Rollback',
    shortLabel: 'Mitigate',
    accent: '#94CD54',
    bgTint: 'rgba(148, 205, 84, 0.18)',
    icon: ShieldCheck,
    plainEnglish: 'Recommends safe containment steps with explicit human confirmation and one-click undo.',
    technicalFact: 'Validates reversible response actions and tracks firewall state honestly without silent actions.',
  },
  {
    id: 'reporting',
    step: 8,
    title: 'Reporting & Audit Trail',
    shortLabel: 'Reporting',
    accent: '#43AFE4',
    bgTint: 'rgba(67, 175, 228, 0.14)',
    icon: FileText,
    plainEnglish: 'Every incident, note, agent trace, and PDF summary stays organized for review and compliance.',
    technicalFact: 'Exports single-incident and session PDF audit reports backed by SQLite incident and audit tables.',
  },
]

export const ArchitectureDiagram: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('xgboost')
  const activeStage = STAGES.find((s) => s.id === selectedId) || STAGES[3]
  const ActiveIcon = activeStage.icon

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-prism-violet/10 border border-prism-violet/25 text-xs font-semibold text-violet-intelligence">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Interactive Architecture Explorer (Illustrative Flow Preview)</span>
        </div>
        <p className="text-xs text-text-secondary">
          Select any stage below to see how KRONOS transforms packets into clear security guidance.
        </p>
      </div>

      {/* Horizontal / Wrapped 8-Stage Pipeline */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon
          const selected = stage.id === selectedId
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setSelectedId(stage.id)}
              aria-pressed={selected}
              className={cn(
                'group relative flex flex-col items-start p-3.5 rounded-[18px] border text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2',
                selected
                  ? 'bg-canvas-primary border-prism-violet shadow-prism-violet -translate-y-0.5'
                  : 'bg-canvas-primary/80 border-border-subtle hover:border-border-strong hover:bg-canvas-primary'
              )}
            >
              <div className="w-full flex items-center justify-between mb-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105"
                  style={{ backgroundColor: stage.bgTint, color: stage.accent }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-bold text-text-muted">0{stage.step}</span>
              </div>
              <span className="font-display text-xs sm:text-sm font-bold text-text-primary leading-tight">
                {stage.shortLabel}
              </span>
              {idx < STAGES.length - 1 && (
                <ArrowRight
                  className="hidden lg:block w-3.5 h-3.5 text-text-muted/70 absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none"
                  aria-hidden="true"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Selected Stage Plain-English & Engineering Detail Panel */}
      <div className="rounded-[24px] bg-canvas-primary border border-border-subtle shadow-prism-card p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: activeStage.bgTint, color: activeStage.accent }}
            >
              <ActiveIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-violet-intelligence">
                Stage {activeStage.step} of {STAGES.length}
              </span>
              <h3 className="font-display text-xl font-bold text-text-primary">
                {activeStage.title}
              </h3>
            </div>
          </div>

          <p className="text-base text-text-primary leading-relaxed">
            {activeStage.plainEnglish}
          </p>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-canvas-secondary border border-border-subtle p-5 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Verified Backend Behavior
          </span>
          <p className="text-sm text-text-secondary leading-relaxed">
            {activeStage.technicalFact}
          </p>
        </div>
      </div>
    </div>
  )
}
