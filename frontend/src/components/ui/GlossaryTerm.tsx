import React, { useState } from 'react'
import { HelpCircle, Radio, History, FlaskConical } from 'lucide-react'
import { cn } from '@/utils/cn'

export const GLOSSARY: Record<string, { title: string; summary: string }> = {
  xgboost: {
    title: 'XGBoost (Decision-Tree Detector)',
    summary:
      'A fast machine-learning classifier that inspects 39 statistical properties of network traffic to spot suspicious patterns.',
  },
  shap: {
    title: 'TreeSHAP (Explainable AI)',
    summary:
      'Shows which exact network signals (like packet speed or failed connections) pushed KRONOS to flag an alert.',
  },
  'risk score': {
    title: 'Risk Score (0–100)',
    summary:
      'A combined urgency number calculated from threat confidence, attack severity, and affected device importance.',
  },
  confidence: {
    title: 'Model Confidence (%)',
    summary:
      'How certain the detector is that this traffic matches the identified threat type or normal benign baseline.',
  },
  'network flow': {
    title: 'Network Flow',
    summary:
      'A summarized conversation between two devices over a few seconds — counting packets and sizes without reading private messages.',
  },
  mitigation: {
    title: 'Mitigation (Safe Containment)',
    summary:
      'An analyst-approved protective step, such as blocking an abusive address, that always excludes your router and includes rollback.',
  },
  'agent execution': {
    title: 'Agent Execution',
    summary:
      'Six small specialized software steps that gather evidence, compute risk, verify safety, and draft an incident summary.',
  },
  rag: {
    title: 'RAG (Threat Knowledge Lookup)',
    summary:
      'Retrieval-Augmented Generation — looks up verified cybersecurity references (MITRE ATT&CK, NIST, CISA) instead of guessing.',
  },
}

interface GlossaryTermProps {
  termKey: keyof typeof GLOSSARY
  label?: string
  className?: string
}

export const GlossaryTerm: React.FC<GlossaryTermProps> = ({ termKey, label, className }) => {
  const [open, setOpen] = useState(false)
  const entry = GLOSSARY[termKey]
  if (!entry) return <span>{label || termKey}</span>

  return (
    <span
      className={cn('relative inline-flex items-center gap-1 align-middle', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        onBlur={() => setOpen(false)}
        aria-label={`Explain ${entry.title}`}
        className="inline-flex items-center gap-1 underline decoration-dotted decoration-violet-intelligence/60 underline-offset-2 text-inherit hover:text-violet-intelligence focus:outline-none focus-visible:ring-1 focus-visible:ring-violet-intelligence rounded"
      >
        <span>{label || termKey}</span>
        <HelpCircle className="w-3 h-3 text-violet-intelligence shrink-0" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute left-0 bottom-full mb-2 z-50 w-64 p-3 rounded-xl bg-canvas-primary border border-border-strong shadow-panel text-left pointer-events-none"
        >
          <span className="block text-[11px] font-display font-bold text-text-primary mb-1">
            {entry.title}
          </span>
          <span className="block text-xs font-sans font-normal text-text-secondary leading-relaxed normal-case tracking-normal">
            {entry.summary}
          </span>
        </span>
      )}
    </span>
  )
}

interface PageIntroBannerProps {
  title: string
  description: React.ReactNode
  dataKind: 'live' | 'historical' | 'simulated' | 'mixed'
  nextAction?: string
  safetyNote?: string
  children?: React.ReactNode
}

export const PageIntroBanner: React.FC<PageIntroBannerProps> = ({
  title,
  description,
  dataKind,
  nextAction,
  safetyNote,
  children,
}) => {
  const badgeMap = {
    live: {
      label: 'Live Data',
      icon: Radio,
      cls: 'bg-emerald-signal/10 text-emerald-signal border-emerald-signal/30',
    },
    historical: {
      label: 'Recorded History',
      icon: History,
      cls: 'bg-violet-intelligence/10 text-violet-intelligence border-violet-intelligence/30',
    },
    simulated: {
      label: 'Controlled Lab / Simulation',
      icon: FlaskConical,
      cls: 'bg-amber-warning/10 text-amber-warning border-amber-warning/30',
    },
    mixed: {
      label: 'Live & Historical',
      icon: Radio,
      cls: 'bg-cyan-electric/10 text-cyan-electric border-cyan-electric/30',
    },
  }

  const badge = badgeMap[dataKind]
  const Icon = badge.icon

  return (
    <div className="rounded-xl border border-border-subtle bg-canvas-primary/90 shadow-panel px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="space-y-1.5 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-sm font-semibold text-text-primary">{title}</h2>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium',
              badge.cls
            )}
          >
            <Icon className="w-3 h-3" />
            {badge.label}
          </span>
          {safetyNote && (
            <span className="text-[11px] text-text-muted font-medium">· {safetyNote}</span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">{description}</p>
        {nextAction && (
          <p className="text-xs text-violet-intelligence font-medium">
            Next step: <span className="text-text-secondary font-normal">{nextAction}</span>
          </p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>}
    </div>
  )
}
