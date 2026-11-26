import React, { useState } from 'react'
import { HelpCircle, Info } from 'lucide-react'
import { cn } from '@/utils/cn'

export const SECURITY_GLOSSARY: Record<string, { term: string; short: string }> = {
  confidence: {
    term: 'Confidence',
    short: 'How certain the machine learning model is about this prediction (0% to 100%).',
  },
  shap: {
    term: 'SHAP Evidence',
    short: 'TreeSHAP shows which measured traffic signals pushed KRONOS toward flagging an attack or normal traffic.',
  },
  mitigation: {
    term: 'Mitigation',
    short: 'Recommended defensive steps to contain a threat. Firewall isolation always asks for your confirmation and can be rolled back.',
  },
  'network flow': {
    term: 'Network Flow',
    short: 'A group of related packets between two addresses summarized into 39 measurable behaviors.',
  },
  'risk score': {
    term: 'Risk Score',
    short: 'A 0–100 urgency score combining threat severity, model confidence, and attack volume.',
  },
  xgboost: {
    term: 'Two-Stage XGBoost',
    short: 'Stage 1 spots abnormal traffic (attack vs. normal); Stage 2 identifies the specific attack category across 33 trained classes.',
  },
  rag: {
    term: 'Threat Knowledge (RAG)',
    short: 'Matches predictions against verified MITRE ATT&CK, NIST, and CISA defensive guidance.',
  },
  'agent execution': {
    term: 'Six-Agent Intelligence',
    short: 'Six specialized analysis stages that inspect evidence, score risk, check safety rules, and draft reports.',
  },
}

export const GlossaryTerm: React.FC<{
  termKey: keyof typeof SECURITY_GLOSSARY | string
  label?: string
  className?: string
}> = ({ termKey, label, className }) => {
  const [open, setOpen] = useState(false)
  const entry = SECURITY_GLOSSARY[termKey.toLowerCase()]
  if (!entry) return <span className={className}>{label || termKey}</span>

  return (
    <span className={cn('relative inline-flex items-center gap-1', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        className="inline-flex items-center gap-1 text-left underline decoration-dotted decoration-violet-intelligence/50 underline-offset-4 hover:text-violet-intelligence transition-colors"
        aria-expanded={open}
        title={entry.short}
      >
        <span>{label || entry.term}</span>
        <HelpCircle className="w-3.5 h-3.5 text-violet-intelligence shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-full mt-2 z-50 w-72 p-3.5 rounded-2xl bg-canvas-primary border border-border-strong shadow-prism-float text-xs text-text-primary leading-relaxed font-sans"
        >
          <span className="font-bold text-violet-intelligence block mb-1">{entry.term}</span>
          {entry.short}
        </span>
      )}
    </span>
  )
}

export type DataOriginKind = 'live' | 'simulated' | 'historical' | 'mixed'

const ORIGIN_STYLES: Record<DataOriginKind, { label: string; cls: string }> = {
  live: { label: 'Live Telemetry', cls: 'bg-prism-mint/16 text-emerald-signal border-prism-mint/40' },
  simulated: { label: 'Controlled Lab', cls: 'bg-prism-violet/14 text-violet-intelligence border-prism-violet/35' },
  historical: { label: 'Stored Records', cls: 'bg-prism-blue/14 text-blue-info border-prism-blue/35' },
  mixed: { label: 'Live + Stored', cls: 'bg-canvas-secondary text-text-secondary border-border-subtle' },
}

export const PageIntroBanner: React.FC<{
  title: string
  description: React.ReactNode
  nextAction?: string
  dataKind?: DataOriginKind
  safetyNote?: string
  children?: React.ReactNode
  className?: string
}> = ({ title, description, nextAction, dataKind, safetyNote, children, className }) => {
  const origin = dataKind ? ORIGIN_STYLES[dataKind] : null

  return (
    <div
      className={cn(
        'rounded-[20px] border border-border-subtle bg-canvas-primary px-5 py-4 shadow-prism-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4',
        className
      )}
    >
      <div className="space-y-1.5 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-prism-violet/12 flex items-center justify-center text-violet-intelligence shrink-0">
            <Info className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold text-text-primary">{title}</h2>
          {origin && (
            <span className={cn('text-[11px] font-semibold px-2.5 py-0.5 rounded-full border', origin.cls)}>
              {origin.label}
            </span>
          )}
          {safetyNote && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-canvas-secondary border border-border-subtle text-text-secondary">
              {safetyNote}
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-4xl">{description}</p>
        {nextAction && (
          <p className="text-xs text-violet-intelligence font-semibold">
            Next step: <span className="font-medium text-text-secondary">{nextAction}</span>
          </p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>}
    </div>
  )
}
