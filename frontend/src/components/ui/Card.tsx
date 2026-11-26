import React from 'react'
import { cn } from '@/utils/cn'

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'soft' | 'glass'
  glowing?: boolean
  glowColor?: 'cyan' | 'crimson' | 'violet'
}

export const Card: React.FC<CardProps> = ({
  children,
  className,
  variant = 'default',
  glowing = false,
  glowColor = 'violet',
  ...props
}) => {
  const glowStyles = {
    cyan: 'shadow-obsidian-glow border-cyan-electric/35',
    crimson: 'shadow-threat-glow border-crimson-threat/35',
    violet: 'shadow-prism-violet border-violet-intelligence/35',
  }

  return (
    <div
      className={cn(
        'rounded-[20px] border transition-colors duration-200',
        variant === 'elevated'
          ? 'bg-canvas-elevated border-border-strong shadow-prism-float'
          : variant === 'soft'
          ? 'bg-canvas-secondary border-border-subtle'
          : variant === 'glass'
          ? 'bg-canvas-primary/88 backdrop-blur-md border-border-subtle shadow-prism-card'
          : 'bg-canvas-primary border-border-subtle shadow-prism-card',
        glowing && glowStyles[glowColor],
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...props
}) => (
  <div
    className={cn('px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3', className)}
    {...props}
  >
    {children}
  </div>
)

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className,
  ...props
}) => (
  <h3
    className={cn(
      'font-display text-sm sm:text-base font-bold text-text-primary tracking-tight flex items-center gap-2',
      className
    )}
    {...props}
  >
    {children}
  </h3>
)

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className,
  ...props
}) => (
  <div className={cn('p-5', className)} {...props}>
    {children}
  </div>
)
