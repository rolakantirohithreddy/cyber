import React from 'react'
import { cn } from '@/utils/cn'

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'subtle'
  glowing?: boolean
  glowColor?: 'cyan' | 'violet' | 'crimson'
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = 'default', glowing = false, glowColor = 'cyan', children, ...props }, ref) => {
    const variantStyles = {
      default: 'bg-canvas-primary border border-border-subtle rounded-lg shadow-panel',
      elevated: 'bg-canvas-elevated border border-border-strong rounded-lg shadow-panel',
      subtle: 'bg-canvas-secondary border border-border-subtle/60 rounded-lg',
    }

    const glowStyles = {
      cyan: 'hover:border-cyan-electric/40 hover:shadow-obsidian-glow',
      violet: 'hover:border-violet-intelligence/40 hover:shadow-violet-glow',
      crimson: 'hover:border-crimson-threat/40 hover:shadow-threat-glow',
    }

    return (
      <div
        ref={ref}
        className={cn(
          variantStyles[variant],
          glowing && 'transition-all duration-200',
          glowing && glowStyles[glowColor],
          className
        )}
        {...props}
      >
        {children}
      </div>
    )
  }
)

Card.displayName = 'Card'

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('p-4 border-b border-border-subtle/50 flex items-center justify-between', className)} {...props}>
    {children}
  </div>
)

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  children,
  ...props
}) => (
  <h3 className={cn('font-display text-sm font-semibold tracking-wide text-text-primary flex items-center gap-2', className)} {...props}>
    {children}
  </h3>
)

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => <div className={cn('p-4', className)} {...props} />
