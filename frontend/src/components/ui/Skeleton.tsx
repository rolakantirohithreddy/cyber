import React from 'react'
import { cn } from '@/utils/cn'

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => {
  return (
    <div
      className={cn(
        'animate-pulse rounded-2xl bg-border-strong/45',
        className
      )}
      {...props}
    />
  )
}

interface InlineEmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export const EmptyState: React.FC<InlineEmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center rounded-[20px] border border-dashed border-border-strong/70 bg-canvas-secondary/60',
        className
      )}
    >
      {icon && (
        <div className="mb-3 w-11 h-11 rounded-2xl bg-canvas-primary border border-border-subtle flex items-center justify-center text-violet-intelligence shadow-sm">
          {icon}
        </div>
      )}
      <h4 className="font-display text-sm font-bold text-text-primary">{title}</h4>
      {description && (
        <p className="text-xs sm:text-sm text-text-secondary mt-1.5 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
