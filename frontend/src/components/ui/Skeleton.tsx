import React from 'react'
import { cn } from '@/utils/cn'

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => {
  return (
    <div
      className={cn('animate-pulse rounded bg-border-subtle/30', className)}
      {...props}
    />
  )
}

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div className={cn('flex flex-col items-center justify-center p-8 text-center rounded-lg border border-dashed border-border-subtle/60 bg-canvas-secondary/40', className)}>
      {icon && <div className="mb-3 text-text-muted">{icon}</div>}
      <h4 className="text-sm font-semibold text-text-primary">{title}</h4>
      {description && <p className="text-xs text-text-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
