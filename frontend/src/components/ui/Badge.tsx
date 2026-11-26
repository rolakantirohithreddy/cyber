import React from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react'
import { cn } from '@/utils/cn'

export type BadgeVariant =
  | 'default'
  | 'neutral'
  | 'cyan'
  | 'violet'
  | 'emerald'
  | 'amber'
  | 'crimson'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'outline'
  | 'severity'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  severity?: string
  dot?: boolean
  withIcon?: boolean
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  severity,
  dot = false,
  withIcon = false,
  className,
  ...props
}) => {
  const styles: Record<string, string> = {
    default: 'bg-canvas-secondary text-text-secondary border-border-subtle',
    neutral: 'bg-canvas-secondary text-text-secondary border-border-subtle',
    outline: 'bg-transparent text-text-primary border-border-strong',
    cyan: 'bg-cyan-electric/12 text-cyan-electric border-cyan-electric/30',
    info: 'bg-prism-blue/14 text-blue-info border-prism-blue/35',
    violet: 'bg-prism-violet/12 text-violet-intelligence border-prism-violet/30',
    emerald: 'bg-prism-mint/16 text-emerald-signal border-prism-mint/35',
    success: 'bg-prism-mint/16 text-emerald-signal border-prism-mint/35',
    amber: 'bg-prism-peach/22 text-amber-warning border-prism-peach/45',
    warning: 'bg-prism-peach/22 text-amber-warning border-prism-peach/45',
    crimson: 'bg-crimson-threat/12 text-crimson-threat border-crimson-threat/35',
    danger: 'bg-crimson-threat/12 text-crimson-threat border-crimson-threat/35',
  }

  let resolvedVariant: string = variant
  let resolvedText = children

  if (variant === 'severity' && severity) {
    const s = severity.toLowerCase()
    if (s === 'critical') {
      resolvedVariant = 'crimson'
      resolvedText = children || 'Critical'
    } else if (s === 'high') {
      resolvedVariant = 'amber'
      resolvedText = children || 'High'
    } else if (s === 'medium') {
      resolvedVariant = 'violet'
      resolvedText = children || 'Medium'
    } else {
      resolvedVariant = 'emerald'
      resolvedText = children || severity
    }
  }

  const StateIcon =
    resolvedVariant === 'crimson' || resolvedVariant === 'danger'
      ? ShieldAlert
      : resolvedVariant === 'amber' || resolvedVariant === 'warning'
      ? AlertTriangle
      : resolvedVariant === 'emerald' || resolvedVariant === 'success'
      ? CheckCircle2
      : resolvedVariant === 'info' || resolvedVariant === 'cyan'
      ? Info
      : AlertCircle

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap',
        styles[resolvedVariant] || styles.default,
        className
      )}
      {...props}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />}
      {withIcon && <StateIcon className="w-3 h-3 shrink-0" aria-hidden="true" />}
      {resolvedText}
    </span>
  )
}
