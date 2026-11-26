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
    <Card
      className={cn(
        'p-10 sm:p-12 text-center flex flex-col items-center justify-center space-y-3',
        className
      )}
    >
      {Icon && (
        <div className="w-13 h-13 p-3 rounded-2xl bg-prism-violet/10 border border-prism-violet/25 flex items-center justify-center text-violet-intelligence mb-1">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="font-display text-base sm:text-lg font-bold text-text-primary">
        {title}
      </h3>
      {description && (
        <p className="text-xs sm:text-sm font-sans text-text-secondary max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </Card>
  )
}

export default EmptyState
