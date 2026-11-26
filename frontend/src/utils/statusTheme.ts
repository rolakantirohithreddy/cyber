/**
 * KRONOS PRISM status & severity semantic helpers.
 */

export type SeverityLevel = 'Critical' | 'High' | 'Medium' | 'Low' | 'Benign' | 'Unknown'

export interface StatusStyle {
  label: string
  bg: string
  border: string
  text: string
  glow?: string
  dotColor: string
}

export function getSeverityStyle(level: string | null | undefined): StatusStyle {
  const norm = (level || 'Unknown').trim().toLowerCase()

  if (norm.includes('crit')) {
    return {
      label: 'Critical',
      bg: 'bg-crimson-threat/12',
      border: 'border-crimson-threat/35',
      text: 'text-crimson-threat',
      glow: 'shadow-threat-glow',
      dotColor: 'bg-crimson-threat',
    }
  }
  if (norm.includes('high')) {
    return {
      label: 'High',
      bg: 'bg-prism-peach/22',
      border: 'border-prism-peach/45',
      text: 'text-amber-warning',
      dotColor: 'bg-prism-peach',
    }
  }
  if (norm.includes('med')) {
    return {
      label: 'Medium',
      bg: 'bg-prism-violet/12',
      border: 'border-prism-violet/30',
      text: 'text-violet-intelligence',
      dotColor: 'bg-prism-violet',
    }
  }
  if (norm.includes('low')) {
    return {
      label: 'Low',
      bg: 'bg-prism-blue/14',
      border: 'border-prism-blue/35',
      text: 'text-blue-info',
      dotColor: 'bg-prism-blue',
    }
  }
  if (norm.includes('benign') || norm.includes('safe') || norm.includes('clean')) {
    return {
      label: 'Benign',
      bg: 'bg-prism-mint/16',
      border: 'border-prism-mint/35',
      text: 'text-emerald-signal',
      dotColor: 'bg-prism-mint',
    }
  }
  return {
    label: 'Unknown',
    bg: 'bg-canvas-secondary',
    border: 'border-border-subtle',
    text: 'text-text-secondary',
    dotColor: 'bg-text-muted',
  }
}

export function getIncidentStatusStyle(status: string | null | undefined): StatusStyle {
  const s = (status || 'Detected').toLowerCase()
  if (s.includes('contained') || s.includes('mitigat')) {
    return {
      label: 'Contained',
      bg: 'bg-prism-mint/16',
      border: 'border-prism-mint/35',
      text: 'text-emerald-signal',
      dotColor: 'bg-prism-mint',
    }
  }
  if (s.includes('investigating') || s.includes('review')) {
    return {
      label: s.includes('investigating') ? 'Investigating' : 'Awaiting Review',
      bg: 'bg-prism-peach/22',
      border: 'border-prism-peach/45',
      text: 'text-amber-warning',
      dotColor: 'bg-prism-peach',
    }
  }
  if (s.includes('resolved')) {
    return {
      label: 'Resolved',
      bg: 'bg-prism-blue/14',
      border: 'border-prism-blue/35',
      text: 'text-blue-info',
      dotColor: 'bg-prism-blue',
    }
  }
  if (s.includes('rolled') || s.includes('false')) {
    return {
      label: s.includes('false') ? 'False Positive' : 'Rolled Back',
      bg: 'bg-canvas-secondary',
      border: 'border-border-strong',
      text: 'text-text-secondary',
      dotColor: 'bg-text-muted',
    }
  }
  return {
    label: 'Detected',
    bg: 'bg-crimson-threat/12',
    border: 'border-crimson-threat/35',
    text: 'text-crimson-threat',
    dotColor: 'bg-crimson-threat',
  }
}

export function getAgentStatusStyle(status: string | null | undefined): StatusStyle {
  const s = (status || 'waiting').toLowerCase()
  if (s === 'running') {
    return {
      label: 'Running',
      bg: 'bg-prism-violet/14',
      border: 'border-prism-violet/40',
      text: 'text-violet-intelligence',
      dotColor: 'bg-prism-violet animate-pulse',
    }
  }
  if (s === 'completed' || s === 'success') {
    return {
      label: 'Completed',
      bg: 'bg-prism-mint/16',
      border: 'border-prism-mint/35',
      text: 'text-emerald-signal',
      dotColor: 'bg-prism-mint',
    }
  }
  if (s === 'failed' || s === 'error') {
    return {
      label: 'Failed',
      bg: 'bg-crimson-threat/12',
      border: 'border-crimson-threat/35',
      text: 'text-crimson-threat',
      dotColor: 'bg-crimson-threat',
    }
  }
  if (s === 'fallback') {
    return {
      label: 'Fallback',
      bg: 'bg-prism-peach/22',
      border: 'border-prism-peach/45',
      text: 'text-amber-warning',
      dotColor: 'bg-prism-peach',
    }
  }
  return {
    label: 'Waiting',
    bg: 'bg-canvas-secondary',
    border: 'border-border-subtle',
    text: 'text-text-secondary',
    dotColor: 'bg-text-muted',
  }
}
