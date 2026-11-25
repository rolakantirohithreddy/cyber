import React from 'react'
import { cn } from '@/utils/cn'
import { getSeverityStyle } from '@/utils/statusTheme'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'severity'
    | 'custom'
    | 'cyan'
    | 'violet'
    | 'emerald'
    | 'amber'
    | 'crimson'
    | 'success'
    | 'danger'
    | 'warning'
    | 'info'
    | 'neutral'
    | 'outline'
  severity?: string
  dot?: boolean
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'custom',
  severity,
  dot = false,
  children,
  ...props
}) => {
  if (variant === 'severity' || severity) {
    const style = getSeverityStyle(severity)
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono font-medium border uppercase tracking-wider select-none',
          style.bg,
          style.border,
          style.text,
          className
        )}
        {...props}
      >
        {dot && <span className={cn('w-1.5 h-1.5 rounded-full', style.dotColor)} />}
        {children || style.label}
      </span>
    )
  }

  const colorStyles: Record<string, string> = {
    cyan: 'bg-cyan-electric/10 text-cyan-electric border-cyan-electric/25',
    violet: 'bg-violet-intelligence/10 text-violet-intelligence border-violet-intelligence/25',
    emerald: 'bg-emerald-signal/10 text-emerald-signal border-emerald-signal/25',
    amber: 'bg-amber-warning/10 text-amber-warning border-amber-warning/25',
    crimson: 'bg-crimson-threat/10 text-crimson-threat border-crimson-threat/25',
    success: 'bg-emerald-signal/10 text-emerald-signal border-emerald-signal/25',
    danger: 'bg-crimson-threat/10 text-crimson-threat border-crimson-threat/25',
    warning: 'bg-amber-warning/10 text-amber-warning border-amber-warning/25',
    info: 'bg-cyan-electric/10 text-cyan-electric border-cyan-electric/25',
    neutral: 'bg-canvas-elevated text-text-secondary border-border-subtle',
    outline: 'bg-transparent text-text-secondary border-border-strong',
    custom: 'bg-canvas-elevated text-text-secondary border-border-subtle',
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono font-medium border select-none',
        colorStyles[variant] || colorStyles.custom,
        className
      )}
      {...props}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}
