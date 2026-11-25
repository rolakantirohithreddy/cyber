/**
 * Status and severity theme mappings adhering to Obsidian Intelligence semantic rules:
 * - Cyan: Active system operations & interactions
 * - Violet: AI intelligence & Multi-Agent orchestration
 * - Emerald: Verified safe activity & Benign flows
 * - Amber: Caution, medium risk & uncertainty
 * - Crimson: High risk & critical incidents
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
      bg: 'bg-crimson-threat/10',
      border: 'border-crimson-threat/30',
      text: 'text-crimson-threat',
      glow: 'glow-threat',
      dotColor: 'bg-crimson-threat',
    }
  }
  if (norm.includes('high')) {
    return {
      label: 'High',
      bg: 'bg-orange-500/10',
      border: 'border-orange-500/30',
      text: 'text-orange-400',
      dotColor: 'bg-orange-500',
    }
  }
  if (norm.includes('med')) {
    return {
      label: 'Medium',
      bg: 'bg-amber-warning/10',
      border: 'border-amber-warning/30',
      text: 'text-amber-warning',
      dotColor: 'bg-amber-warning',
    }
  }
  if (norm.includes('low')) {
    return {
      label: 'Low',
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/30',
      text: 'text-blue-400',
      dotColor: 'bg-blue-400',
    }
  }
  if (norm.includes('benign') || norm.includes('safe') || norm.includes('clean')) {
    return {
      label: 'Benign',
      bg: 'bg-emerald-signal/10',
      border: 'border-emerald-signal/30',
      text: 'text-emerald-signal',
      dotColor: 'bg-emerald-signal',
    }
  }
  return {
    label: 'Unknown',
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/30',
    text: 'text-slate-400',
    dotColor: 'bg-slate-400',
  }
}

export function getIncidentStatusStyle(status: string | null | undefined): StatusStyle {
  const s = (status || 'Detected').toLowerCase()
  if (s.includes('contained') || s.includes('mitigat')) {
    return {
      label: 'Contained',
      bg: 'bg-emerald-signal/10',
      border: 'border-emerald-signal/30',
      text: 'text-emerald-signal',
      dotColor: 'bg-emerald-signal',
    }
  }
  if (s.includes('review')) {
    return {
      label: 'Awaiting Review',
      bg: 'bg-amber-warning/10',
      border: 'border-amber-warning/30',
      text: 'text-amber-warning',
      dotColor: 'bg-amber-warning',
    }
  }
  if (s.includes('resolved')) {
    return {
      label: 'Resolved',
      bg: 'bg-cyan-electric/10',
      border: 'border-cyan-electric/30',
      text: 'text-cyan-electric',
      dotColor: 'bg-cyan-electric',
    }
  }
  return {
    label: 'Detected',
    bg: 'bg-crimson-threat/10',
    border: 'border-crimson-threat/30',
    text: 'text-crimson-threat',
    dotColor: 'bg-crimson-threat',
  }
}

export function getAgentStatusStyle(status: string | null | undefined): StatusStyle {
  const s = (status || 'waiting').toLowerCase()
  if (s === 'running') {
    return {
      label: 'Running',
      bg: 'bg-violet-intelligence/15',
      border: 'border-violet-intelligence/50',
      text: 'text-violet-intelligence',
      dotColor: 'bg-violet-intelligence animate-pulse',
    }
  }
  if (s === 'completed' || s === 'success') {
    return {
      label: 'Completed',
      bg: 'bg-emerald-signal/10',
      border: 'border-emerald-signal/30',
      text: 'text-emerald-signal',
      dotColor: 'bg-emerald-signal',
    }
  }
  if (s === 'failed' || s === 'error') {
    return {
      label: 'Failed',
      bg: 'bg-crimson-threat/10',
      border: 'border-crimson-threat/30',
      text: 'text-crimson-threat',
      dotColor: 'bg-crimson-threat',
    }
  }
  if (s === 'fallback') {
    return {
      label: 'Fallback',
      bg: 'bg-amber-warning/10',
      border: 'border-amber-warning/30',
      text: 'text-amber-warning',
      dotColor: 'bg-amber-warning',
    }
  }
  return {
    label: 'Waiting',
    bg: 'bg-slate-800/20',
    border: 'border-slate-700/30',
    text: 'text-slate-400',
    dotColor: 'bg-slate-500',
  }
}
