import React from 'react'
import { LucideIcon } from 'lucide-react'
import { Card } from './Card'
import { cn } from '@/utils/cn'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}) => {
  return (
    <Card className={cn('p-12 text-center flex flex-col items-center justify-center space-y-3', className)}>
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-canvas-elevated border border-border-subtle flex items-center justify-center text-text-muted mb-1">
          <Icon className="w-6 h-6 text-text-muted" />
        </div>
      )}
      <h3 className="font-display text-base font-semibold text-text-primary">{title}</h3>
      {description && (
        <p className="text-xs font-sans text-text-muted max-w-sm leading-relaxed">{description}</p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </Card>
  )
}
export default EmptyState